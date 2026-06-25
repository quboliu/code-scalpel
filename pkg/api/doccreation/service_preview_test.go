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

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpAppendSection, nil, nil)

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

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, nil, nil)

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

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, nil, nil)

	if !strings.Contains(got, "## 来源范围") {
		t.Fatalf("preview missing source scope section, got:\n%s", got)
	}
	if !strings.Contains(got, "已选择 2 个项目作为生成来源") {
		t.Fatalf("preview missing source count, got:\n%s", got)
	}
}

func TestRenderProposalPreviewUsesDocumentTemplate(t *testing.T) {
	plan := &models.DocCreationPlan{
		Goal:             "生成跨项目设计文档",
		SourceProjectIDs: mustMarshalStrings([]string{uuid.NewString()}),
	}
	doc := &models.Document{Title: "跨项目设计"}
	template := &templateVersionRecord{
		ID:           uuid.New(),
		TemplateID:   uuid.New(),
		TemplateSlug: "tech-design",
		TemplateName: "技术设计",
		VersionNo:    3,
		BodyMarkdown: "# {{ title }}\n\n## 背景与目标\n\n{{ goal }}\n\n" +
			"## 图表\n\n已选 {{ diagram_template_count }} 个图表模板。",
	}
	diagramRef := diagramReference{
		ID:              uuid.NewString(),
		Name:            "服务调用流程",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		SourceKind:      string(models.DiagramSourceBuiltin),
		LatestVersionNo: 1,
	}

	got := renderProposalPreview(plan, doc, models.DocumentProposalOpReplaceDocument, template, []diagramReference{diagramRef})

	for _, fragment := range []string{
		"# 跨项目设计",
		"## 背景与目标",
		"生成跨项目设计文档",
		"已选 1 个图表模板",
		"## 图表草案",
		"```mermaid",
		"flowchart TD",
		"## 生成上下文",
		"文档模板：技术设计 v3",
		"已选择 1 个图表模板作为图表格式参考",
	} {
		if !strings.Contains(got, fragment) {
			t.Fatalf("template preview missing %q, got:\n%s", fragment, got)
		}
	}
}
