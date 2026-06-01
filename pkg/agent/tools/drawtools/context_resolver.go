package drawtools

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

// MentionKind classifies the four supported @ reference kinds.
type MentionKind string

const (
	MentionProject MentionKind = "project"
	MentionSymbol  MentionKind = "symbol"
	MentionFile    MentionKind = "file"
	MentionDiagram MentionKind = "diagram"
)

// Mention is one parsed @ token from a user message.
type Mention struct {
	Kind  MentionKind
	Value string
	Raw   string // original "@kind:value" form, for echoing in resolution notes
}

// mentionRe captures `@kind:value` where value is anything up to whitespace
// or punctuation that's commonly a clause separator (comma / 句号 etc.).
//
//	@project:foo                           ✓
//	@symbol:pkg/internal.Foo               ✓
//	@file:src/path/to/file.go              ✓
//	@diagram:550e8400-e29b-41d4-a716-…     ✓
var mentionRe = regexp.MustCompile(`@(project|symbol|file|diagram):([^\s,，。;；]+)`)

// ParseMentions extracts every @ reference appearing in text in order. Order
// is preserved so a downstream resolver can render them in a deterministic
// block. Duplicates are kept — if the user repeated a reference, it's
// reasonable for the appended block to repeat it too (the LLM can dedup).
func ParseMentions(text string) []Mention {
	matches := mentionRe.FindAllStringSubmatchIndex(text, -1)
	out := make([]Mention, 0, len(matches))
	for _, m := range matches {
		raw := text[m[0]:m[1]]
		kind := MentionKind(text[m[2]:m[3]])
		value := text[m[4]:m[5]]
		out = append(out, Mention{Kind: kind, Value: value, Raw: raw})
	}
	return out
}

// Resolvers bundles the per-kind hooks the caller wires in. Any nil hook
// results in "(未解析: <Raw>)" annotation in the appended block; the LLM is
// expected to follow up with a regular tool call to disambiguate.
//
// Each resolver receives the bare value (without the `@kind:` prefix) and
// returns a short fact summary to render to the user message.
type Resolvers struct {
	Project func(ctx context.Context, projectID string) (string, error)
	Symbol  func(ctx context.Context, qualifiedName string) (string, error)
	File    func(ctx context.Context, path string) (string, error)
	Diagram func(ctx context.Context, diagramID uuid.UUID) (string, error)
}

// ResolveAndAppend returns the user message with a "[已解析引用]" block appended
// when at least one mention is found. The block is plain text the agent can
// consume as additional context. If no mentions are found, text is returned
// unchanged.
//
// Resolution failures never abort the operation: each failure becomes a
// single annotated line so the LLM can decide whether to follow up with an
// explicit tool call.
func ResolveAndAppend(ctx context.Context, text string, r Resolvers) string {
	mentions := ParseMentions(text)
	if len(mentions) == 0 {
		return text
	}

	var b strings.Builder
	b.WriteString(text)
	b.WriteString("\n\n[已解析引用]\n")
	for _, m := range mentions {
		summary, err := resolveOne(ctx, m, r)
		if err != nil {
			fmt.Fprintf(&b, "- %s （未解析: %s）\n", m.Raw, err.Error())
			continue
		}
		fmt.Fprintf(&b, "- %s → %s\n", m.Raw, summary)
	}
	return b.String()
}

func resolveOne(ctx context.Context, m Mention, r Resolvers) (string, error) {
	switch m.Kind {
	case MentionProject:
		if r.Project == nil {
			return "", fmt.Errorf("无 project 解析器")
		}
		return r.Project(ctx, m.Value)
	case MentionSymbol:
		if r.Symbol == nil {
			return "", fmt.Errorf("无 symbol 解析器")
		}
		return r.Symbol(ctx, m.Value)
	case MentionFile:
		if r.File == nil {
			return "", fmt.Errorf("无 file 解析器")
		}
		return r.File(ctx, m.Value)
	case MentionDiagram:
		if r.Diagram == nil {
			return "", fmt.Errorf("无 diagram 解析器")
		}
		id, err := uuid.Parse(m.Value)
		if err != nil {
			return "", fmt.Errorf("diagram id 不是合法 UUID")
		}
		return r.Diagram(ctx, id)
	}
	return "", fmt.Errorf("未知引用类型: %s", m.Kind)
}

// NewDiagramResolver is a convenience: returns a Diagram resolver bound to the
// given diagramset service and current user. Used by the agent invocation site
// to build a Resolvers struct without re-implementing the lookup in each call
// site.
func NewDiagramResolver(svc *diagramset.Service, userID uuid.UUID) func(context.Context, uuid.UUID) (string, error) {
	return func(_ context.Context, id uuid.UUID) (string, error) {
		d, err := svc.Get(userID, id)
		if err != nil {
			return "", err
		}
		tags := make([]string, 0, len(d.Tags))
		for _, t := range d.Tags {
			tags = append(tags, t.Tag)
		}
		head := d.Source
		if len(head) > 160 {
			head = head[:160] + "…"
		}
		return fmt.Sprintf("name=%q engine=%s tags=[%s] head=%q",
			d.Name, d.Engine, strings.Join(tags, ","), head), nil
	}
}
