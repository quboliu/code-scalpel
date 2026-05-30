package doccreation

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestNormalizeTagsTrimsAndDedupes(t *testing.T) {
	got := normalizeTags([]string{" arch ", "", "doc", "arch", " doc "})

	var tags []string
	if err := json.Unmarshal([]byte(got), &tags); err != nil {
		t.Fatalf("normalizeTags returned invalid JSON: %v", err)
	}

	want := []string{"arch", "doc"}
	if len(tags) != len(want) {
		t.Fatalf("got %v want %v", tags, want)
	}
	for i := range want {
		if tags[i] != want[i] {
			t.Fatalf("got %v want %v", tags, want)
		}
	}
}

func TestOperationTypeForIntent(t *testing.T) {
	cases := []struct {
		intent string
		want   string
	}{
		{"", models.DocumentProposalOpReplaceDocument},
		{"create", models.DocumentProposalOpReplaceDocument},
		{"rewrite_document", models.DocumentProposalOpReplaceDocument},
		{"append_section", models.DocumentProposalOpAppendSection},
		{"replace_section", models.DocumentProposalOpReplaceSection},
	}

	for _, c := range cases {
		if got := operationTypeForIntent(c.intent); got != c.want {
			t.Fatalf("operationTypeForIntent(%q) = %q, want %q", c.intent, got, c.want)
		}
	}
}

func TestRenderProposalPreviewPreservesAppendBase(t *testing.T) {
	plan := &models.DocCreationPlan{Goal: "补充验证方案"}
	doc := &models.Document{Title: "实施计划", Markdown: "# 实施计划\n\n已有正文"}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpAppendSection)

	if !strings.HasPrefix(got, "# 实施计划\n\n已有正文") {
		t.Fatalf("append preview must preserve existing markdown, got:\n%s", got)
	}
	if !strings.Contains(got, "## 补充验证方案") {
		t.Fatalf("append preview must add target section, got:\n%s", got)
	}
}

func TestRenderProposalPreviewReplaceDocumentIncludesTraceNotice(t *testing.T) {
	plan := &models.DocCreationPlan{Goal: "生成跨项目设计文档"}
	doc := &models.Document{Title: "跨项目设计"}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument)

	for _, fragment := range []string{"# 跨项目设计", "## 创作目标", "## 证据与过程", "MVP 阶段尚未接入"} {
		if !strings.Contains(got, fragment) {
			t.Fatalf("replace preview missing %q, got:\n%s", fragment, got)
		}
	}
}

func TestSameUUIDPointer(t *testing.T) {
	left := uuid.New()
	right := left
	other := uuid.New()

	if !sameUUIDPointer(nil, nil) {
		t.Fatal("nil pointers should match")
	}
	if !sameUUIDPointer(&left, &right) {
		t.Fatal("same UUID values should match")
	}
	if sameUUIDPointer(&left, &other) {
		t.Fatal("different UUID values should not match")
	}
	if sameUUIDPointer(&left, nil) {
		t.Fatal("one nil pointer should not match")
	}
}
