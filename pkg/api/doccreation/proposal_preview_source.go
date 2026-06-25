package doccreation

import (
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type proposalPreviewSource struct {
	markdown    string
	generatedBy string
	sessionID   *uuid.UUID
}

func proposalPreviewSourceForBuild(input proposalBuildInput, operation string) proposalPreviewSource {
	source := proposalPreviewSource{
		markdown:    renderProposalPreview(input.plan, input.doc, operation, input.template, input.diagramRefs),
		generatedBy: "doc_creation_rule_based",
	}
	if input.agentResult == nil || input.agentResult.SessionID == uuid.Nil {
		return source
	}

	sessionID := input.agentResult.SessionID
	source.sessionID = &sessionID
	source.generatedBy = "doc_creation_agent"
	if agentPreview := strings.TrimSpace(input.agentResult.PreviewMarkdown); agentPreview != "" {
		if operation != models.DocumentProposalOpReplaceRange {
			agentPreview = stripDocAgentConversationalPreamble(agentPreview)
		}
		source.markdown = agentPreview
	}
	return source
}
