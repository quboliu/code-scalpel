package doccreation

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestProposalPreviewSourceFallsBackWithoutAgentSession(t *testing.T) {
	input := proposalPreviewSourceTestInput()
	input.agentResult = &DocAgentResult{
		PreviewMarkdown: "# Agent Preview\n\n没有 session 的结果不应覆盖规则 fallback。",
	}

	source := proposalPreviewSourceForBuild(input, models.DocumentProposalOpReplaceDocument)

	if source.sessionID != nil {
		t.Fatalf("sessionID = %v, want nil", source.sessionID)
	}
	if source.generatedBy != "doc_creation_rule_based" {
		t.Fatalf("generatedBy = %q, want rule based", source.generatedBy)
	}
	if strings.Contains(source.markdown, "Agent Preview") {
		t.Fatalf("preview used session-less agent result: %q", source.markdown)
	}
}

func TestProposalPreviewSourceKeepsReplaceRangeAgentPreviewUnstripped(t *testing.T) {
	sessionID := uuid.New()
	input := proposalPreviewSourceTestInput()
	input.agentResult = &DocAgentResult{
		SessionID: sessionID,
		PreviewMarkdown: strings.Join([]string{
			"好的，遵照您的指示。",
			"",
			"# 选区替换片段",
			"",
			"这是替换内容。",
		}, "\n"),
	}

	source := proposalPreviewSourceForBuild(input, models.DocumentProposalOpReplaceRange)

	if source.sessionID == nil || *source.sessionID != sessionID {
		t.Fatalf("sessionID = %v, want %s", source.sessionID, sessionID)
	}
	if source.generatedBy != "doc_creation_agent" {
		t.Fatalf("generatedBy = %q, want doc_creation_agent", source.generatedBy)
	}
	if !strings.Contains(source.markdown, "好的，遵照您的指示。") {
		t.Fatalf("replace_range preview was stripped: %q", source.markdown)
	}
}

func proposalPreviewSourceTestInput() proposalBuildInput {
	return proposalBuildInput{
		plan: &models.DocCreationPlan{
			ID:               uuid.New(),
			Goal:             "生成测试文档",
			OperationIntent:  "rewrite_document",
			SourceProjectIDs: "[]",
		},
		doc: &models.Document{
			ID:       uuid.New(),
			Title:    "测试文档",
			Markdown: "# 测试文档\n\n旧内容",
		},
	}
}
