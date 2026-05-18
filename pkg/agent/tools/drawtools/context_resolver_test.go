package drawtools

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestParseMentions(t *testing.T) {
	cases := []struct {
		name string
		in   string
		want []Mention
	}{
		{
			"single project",
			"画一下 @project:foo 的入口",
			[]Mention{{Kind: MentionProject, Value: "foo", Raw: "@project:foo"}},
		},
		{
			"four kinds in one message",
			"基于 @project:my-rs 中 @symbol:pkg/foo.Bar 和 @file:src/main.go，参考 @diagram:550e8400-e29b-41d4-a716-446655440000",
			[]Mention{
				{Kind: MentionProject, Value: "my-rs", Raw: "@project:my-rs"},
				{Kind: MentionSymbol, Value: "pkg/foo.Bar", Raw: "@symbol:pkg/foo.Bar"},
				{Kind: MentionFile, Value: "src/main.go", Raw: "@file:src/main.go"},
				{Kind: MentionDiagram, Value: "550e8400-e29b-41d4-a716-446655440000", Raw: "@diagram:550e8400-e29b-41d4-a716-446655440000"},
			},
		},
		{
			"chinese comma terminates value",
			"@project:abc，请帮我",
			[]Mention{{Kind: MentionProject, Value: "abc", Raw: "@project:abc"}},
		},
		{
			"no mentions returns empty",
			"plain text without any references",
			nil,
		},
		{
			"unknown kind is ignored",
			"@nonsense:xyz should not parse",
			nil,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := ParseMentions(tc.in)
			if len(got) != len(tc.want) {
				t.Fatalf("got %d mentions, want %d (got=%+v)", len(got), len(tc.want), got)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Errorf("mention[%d] = %+v, want %+v", i, got[i], tc.want[i])
				}
			}
		})
	}
}

func TestResolveAndAppend_NoMentions(t *testing.T) {
	// Pass-through: text without mentions should be returned unchanged.
	in := "no mentions here"
	out := ResolveAndAppend(context.Background(), in, Resolvers{})
	if out != in {
		t.Errorf("expected pass-through, got %q", out)
	}
}

func TestResolveAndAppend_WithResolvers(t *testing.T) {
	r := Resolvers{
		Project: func(_ context.Context, id string) (string, error) {
			return "project-name=" + id, nil
		},
		Diagram: func(_ context.Context, id uuid.UUID) (string, error) {
			return "diagram-loaded-" + id.String()[:8], nil
		},
	}
	in := "use @project:foo with style @diagram:550e8400-e29b-41d4-a716-446655440000"
	out := ResolveAndAppend(context.Background(), in, r)
	if !strings.Contains(out, "[已解析引用]") {
		t.Fatalf("missing resolved block: %s", out)
	}
	if !strings.Contains(out, "project-name=foo") {
		t.Errorf("project resolution missing: %s", out)
	}
	if !strings.Contains(out, "diagram-loaded-550e8400") {
		t.Errorf("diagram resolution missing: %s", out)
	}
}

func TestResolveAndAppend_FailureAnnotated(t *testing.T) {
	// A nil resolver for a kind must annotate "未解析", not abort.
	r := Resolvers{
		Project: nil,
		Symbol: func(_ context.Context, _ string) (string, error) {
			return "", errors.New("entity lookup failed")
		},
	}
	in := "ref @project:p1 and @symbol:Foo"
	out := ResolveAndAppend(context.Background(), in, r)
	if !strings.Contains(out, "@project:p1 （未解析: 无 project 解析器）") {
		t.Errorf("expected nil-resolver annotation, got: %s", out)
	}
	if !strings.Contains(out, "@symbol:Foo （未解析: entity lookup failed）") {
		t.Errorf("expected resolver-error annotation, got: %s", out)
	}
}

func TestResolveAndAppend_InvalidUUID(t *testing.T) {
	r := Resolvers{
		Diagram: func(_ context.Context, id uuid.UUID) (string, error) {
			return id.String(), nil
		},
	}
	out := ResolveAndAppend(context.Background(), "@diagram:not-a-uuid", r)
	if !strings.Contains(out, "未解析") {
		t.Errorf("expected unparsed annotation for bad UUID, got: %s", out)
	}
}
