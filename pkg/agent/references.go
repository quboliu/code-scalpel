package agent

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

// Reference 是一条结构化 @ 引用（03 §A.2 冻结契约，JSON 键与 drawchat.Reference 一致）。
type Reference = composerctx.Reference

// CommandInvocation 是 / 命令的结构化负载（03 §A.2 冻结契约，键与 drawchat 一致）。
type CommandInvocation = composerctx.CommandInvocation

// Reference kind 枚举（03 §A.1，前后端必须一致）。pkg/agent 仅保留别名，
// 解析语义由 Composer Context Resolution Module 拥有。
const (
	refKindCodeset         = composerctx.RefKindCodeset
	refKindDiagramSet      = composerctx.RefKindDiagramSet
	refKindDocument        = composerctx.RefKindDocument
	refKindWritingParadigm = composerctx.RefKindWritingParadigm
	refKindDiagramParadigm = composerctx.RefKindDiagramParadigm
	refKindSymbol          = composerctx.RefKindSymbol
	refKindFile            = composerctx.RefKindFile
)

// resolveReferenceContext 是 Cody / code-agent 的 Adapter 辅助函数：共享 Module
// 负责解析，pkg/agent 只把结构化结果渲染成旧 query 注入文本。
func resolveReferenceContext(db *gorm.DB, userID uuid.UUID, refs []Reference) string {
	if db == nil || len(refs) == 0 {
		return ""
	}
	result := composerctx.NewResolver(db).Resolve(userID, refs, nil)
	logDroppedComposerReferences(userID, result.DroppedReferences)
	return renderReferenceContext(result, refs)
}

// composeAskQuery 把 @ 引用注入上下文 + / 命令 skill prompt 拌进本轮 user query
// （arm-the-turn）。无注入则原样返回 query。注入块用清晰分隔标注，便于 LLM 区分
// 「附加上下文」与「用户问题」。
func composeAskQuery(db *gorm.DB, userID uuid.UUID, query string, refs []Reference, command *CommandInvocation) string {
	if db == nil || (len(refs) == 0 && !hasSkillCommand(command)) {
		return query
	}

	result := composerctx.NewResolver(db).Resolve(userID, refs, command)
	logDroppedComposerReferences(userID, result.DroppedReferences)

	var blocks []string

	if result.Command != nil {
		blocks = append(blocks, "【本轮命令指引（/"+result.Command.SkillSlug+"）】\n"+result.Command.Prompt)
	}

	if refCtx := renderReferenceContext(result, refs); refCtx != "" {
		blocks = append(blocks, "【本轮引用的资源（@）】\n"+refCtx)
	}

	if len(blocks) == 0 {
		return query
	}
	blocks = append(blocks, "【用户问题】\n"+query)
	return strings.Join(blocks, "\n\n")
}

func hasSkillCommand(command *CommandInvocation) bool {
	return command != nil && strings.TrimSpace(command.SkillSlug) != ""
}

func logDroppedComposerReferences(userID uuid.UUID, drops []composerctx.DroppedReference) {
	for _, drop := range drops {
		slog.Warn("agent: drop composer reference",
			"kind", drop.Kind, "id", drop.ID, "label", drop.Label,
			"user_id", userID, "reason", drop.Reason)
	}
}

type referenceRenderKey struct {
	kind string
	id   string
}

func renderReferenceContext(result composerctx.Result, refs []Reference) string {
	var b strings.Builder
	handles := groupHandlesByReference(result.Handles)
	blocks := groupBlocksByReference(result.InlineBlocks)

	for _, ref := range refs {
		key := referenceRenderKey{kind: strings.TrimSpace(ref.Kind), id: strings.TrimSpace(ref.ID)}
		if key.kind == "" || key.id == "" {
			continue
		}
		if queue := handles[key]; len(queue) > 0 {
			appendHandleReference(&b, queue[0])
			handles[key] = queue[1:]
			continue
		}
		if queue := blocks[key]; len(queue) > 0 {
			appendInlineBlock(&b, queue[0])
			blocks[key] = queue[1:]
		}
	}

	for _, handle := range result.Handles {
		if handle.InputID == "" {
			appendHandleReference(&b, handle)
		}
	}
	for _, block := range result.InlineBlocks {
		if block.InputID == "" {
			appendInlineBlock(&b, block)
		}
	}

	return strings.TrimSpace(b.String())
}

func groupHandlesByReference(handles []composerctx.HandleReference) map[referenceRenderKey][]composerctx.HandleReference {
	out := make(map[referenceRenderKey][]composerctx.HandleReference, len(handles))
	for _, handle := range handles {
		key := referenceRenderKey{kind: handle.Kind, id: firstNonEmpty(handle.InputID, handle.ID)}
		out[key] = append(out[key], handle)
	}
	return out
}

func groupBlocksByReference(blocks []composerctx.InlineBlock) map[referenceRenderKey][]composerctx.InlineBlock {
	out := make(map[referenceRenderKey][]composerctx.InlineBlock, len(blocks))
	for _, block := range blocks {
		key := referenceRenderKey{kind: block.Kind, id: firstNonEmpty(block.InputID, block.ID)}
		out[key] = append(out[key], block)
	}
	return out
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func appendHandleReference(b *strings.Builder, handle composerctx.HandleReference) {
	if handle.Name == "project_id" {
		fmt.Fprintf(b, "- [%s] %s（project_id=%s）—— 大资源，未 inline；"+
			"如需其代码内容请用 codeset 检索 / 图谱工具按需查询。\n", handle.Kind, handle.Title, handle.Value)
		return
	}
	fmt.Fprintf(b, "- [%s] %s（%s=%s）—— 大资源，未 inline。\n", handle.Kind, handle.Title, handle.Name, handle.Value)
}

func appendInlineBlock(b *strings.Builder, block composerctx.InlineBlock) {
	if block.Omitted {
		fmt.Fprintf(b, "- [%s] %s —— （已达本轮引用注入总额上限，正文省略）\n", block.Kind, block.Title)
		return
	}
	body := strings.TrimSpace(block.Body)
	if body == "" {
		fmt.Fprintf(b, "- [%s] %s —— （正文为空）\n", block.Kind, block.Title)
		return
	}
	fmt.Fprintf(b, "\n## [%s] %s\n", block.Kind, block.Title)
	b.WriteString(body)
	if block.Truncated {
		b.WriteString("\n…（正文超长，已截断）")
	}
	b.WriteString("\n")
}

type displayReferenceSummary struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
}

type displayCommandSummary struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

type displayMessageMetadata struct {
	References []displayReferenceSummary `json:"references,omitempty"`
	Command    *displayCommandSummary    `json:"command,omitempty"`
}

const (
	composerCommandMarker = "【本轮命令指引（/"
	composerRefsMarker    = "【本轮引用的资源（@）】"
	composerUserMarker    = "【用户问题】"
)

// displayTextAndMetadataFromComposedQuery projects a composeAskQuery() string back
// into a human-readable user bubble plus compact display metadata. It deliberately
// does not change the stored full-fidelity message: LoadHistory still replays the
// hydrated context to the model, while Cody history no longer expands the resource
// body into the visible transcript.
func displayTextAndMetadataFromComposedQuery(text string) (string, string) {
	userIdx := strings.LastIndex(text, composerUserMarker)
	if userIdx < 0 {
		return text, "{}"
	}

	prefix := text[:userIdx]
	if !strings.Contains(prefix, composerRefsMarker) && !strings.Contains(prefix, composerCommandMarker) {
		return text, "{}"
	}

	display := text[userIdx+len(composerUserMarker):]
	display = strings.TrimPrefix(display, "\n")
	display = strings.TrimSpace(display)

	meta := displayMessageMetadata{
		References: extractDisplayReferenceSummaries(prefix),
		Command:    extractDisplayCommandSummary(prefix),
	}
	raw, err := json.Marshal(meta)
	if err != nil || string(raw) == "{}" {
		return display, "{}"
	}
	return display, string(raw)
}

func extractDisplayCommandSummary(text string) *displayCommandSummary {
	idx := strings.Index(text, composerCommandMarker)
	if idx < 0 {
		return nil
	}
	rest := text[idx+len(composerCommandMarker):]
	end := strings.Index(rest, "）】")
	if end < 0 {
		return nil
	}
	slug := strings.TrimSpace(rest[:end])
	if slug == "" {
		return nil
	}
	return &displayCommandSummary{SkillSlug: slug}
}

func extractDisplayReferenceSummaries(text string) []displayReferenceSummary {
	idx := strings.Index(text, composerRefsMarker)
	if idx < 0 {
		return nil
	}
	section := text[idx+len(composerRefsMarker):]
	var out []displayReferenceSummary
	seen := map[string]bool{}
	for _, rawLine := range strings.Split(section, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" {
			continue
		}
		var kind, label string
		switch {
		case strings.HasPrefix(line, "## ["):
			kind, label = parseDisplayReferenceLine(strings.TrimPrefix(line, "## "))
		case strings.HasPrefix(line, "- ["):
			kind, label = parseDisplayReferenceLine(strings.TrimPrefix(line, "- "))
		default:
			continue
		}
		if kind == "" || label == "" {
			continue
		}
		key := kind + ":" + label
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, displayReferenceSummary{Kind: kind, Label: label})
	}
	return out
}

func parseDisplayReferenceLine(line string) (kind, label string) {
	if !strings.HasPrefix(line, "[") {
		return "", ""
	}
	endKind := strings.Index(line, "]")
	if endKind < 0 {
		return "", ""
	}
	kind = strings.TrimSpace(line[1:endKind])
	label = strings.TrimSpace(line[endKind+1:])
	for _, sep := range []string{"——", "（project_id=", " -- "} {
		if i := strings.Index(label, sep); i >= 0 {
			label = strings.TrimSpace(label[:i])
		}
	}
	return kind, label
}
