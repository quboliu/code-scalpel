package doccreation

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpAppendSection, nil)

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

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, nil)

	for _, fragment := range []string{"# 跨项目设计", "## 创作目标", "## 证据与过程", "MVP 阶段尚未接入"} {
		if !strings.Contains(got, fragment) {
			t.Fatalf("replace preview missing %q, got:\n%s", fragment, got)
		}
	}
}

func TestRenderProposalPreviewIncludesSourceScope(t *testing.T) {
	plan := &models.DocCreationPlan{
		Goal:             "生成跨项目设计文档",
		SourceProjectIDs: mustMarshalStrings([]string{uuid.NewString(), uuid.NewString()}),
	}
	doc := &models.Document{Title: "跨项目设计"}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, nil)

	if !strings.Contains(got, "## 来源范围") {
		t.Fatalf("preview missing source scope section, got:\n%s", got)
	}
	if !strings.Contains(got, "已选择 2 个项目作为生成来源") {
		t.Fatalf("preview missing source count, got:\n%s", got)
	}
}
