package doccreation

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type proposalBuildInput struct {
	userID           uuid.UUID
	plan             *models.DocCreationPlan
	doc              *models.Document
	currentRevision  *models.DocumentRevision
	template         *templateVersionRecord
	sourceProjectIDs []string
	diagramRefs      []diagramReference
	agentResult      *DocAgentResult
}

func buildDocumentChangeProposal(input proposalBuildInput) (models.DocumentChangeProposal, error) {
	operation := operationTypeForIntent(input.plan.OperationIntent)
	diagramSetIDs := diagramReferenceIDs(input.diagramRefs)
	diagramUsages := diagramUsagesForDiagramReferences(input.diagramRefs)
	preview := renderProposalPreview(input.plan, input.doc, operation, input.template, input.diagramRefs)

	var sessionID *uuid.UUID
	generatedBy := "doc_creation_rule_based"
	if input.agentResult != nil && input.agentResult.SessionID != uuid.Nil {
		sid := input.agentResult.SessionID
		sessionID = &sid
		generatedBy = "doc_creation_agent"
		if agentPreview := strings.TrimSpace(input.agentResult.PreviewMarkdown); agentPreview != "" {
			if operation != models.DocumentProposalOpReplaceRange {
				agentPreview = stripDocAgentConversationalPreamble(agentPreview)
			}
			preview = agentPreview
		}
	}

	evidenceRefs := generationEvidenceRefs(input.sourceProjectIDs, input.template, diagramSetIDs)
	// replace_range：preview 是"选区替换片段"，跳过整文后处理（否则会把图表块/
	// 引用脚注塞进一句话的替换里，splice 后污染选区）（codex 复审 P1）。
	if operation != models.DocumentProposalOpReplaceRange {
		preview = ensureDiagramBlocksInMarkdown(preview, input.diagramRefs)
		preview = ensureCitationFootnotesInMarkdown(preview, evidenceRefs)
	}

	patch := map[string]any{
		"operation_type":     operation,
		"goal":               input.plan.Goal,
		"plan_id":            input.plan.ID.String(),
		"source_project_ids": input.sourceProjectIDs,
		"diagram_set_ids":    diagramSetIDs,
		"diagram_usages":     diagramUsages,
		"namespace_chain":    proposalNamespaceChain(diagramSetIDs),
		"generated_by":       generatedBy,
		"generated_at":       time.Now().UTC().Format(time.RFC3339),
	}
	if sessionID != nil {
		patch["agent_session_id"] = sessionID.String()
		patch["agent_skill_slug"] = docCreationAgentSkillSlug
	}
	if input.template != nil {
		patch["document_template_version_id"] = input.template.ID.String()
		patch["document_template_id"] = input.template.TemplateID.String()
		patch["document_template_slug"] = input.template.TemplateSlug
		patch["document_template_name"] = input.template.TemplateName
		patch["document_template_version_no"] = input.template.VersionNo
	}

	proposalStatus := models.DocumentProposalStatusPending
	markdownPatch, patchedPreview, patchErr := buildMarkdownPatchForProposal(input.plan, input.doc, operation, preview, input.template, input.diagramRefs)
	patch["markdown_patch"] = markdownPatch
	if patchErr != nil {
		if !errors.Is(patchErr, ErrProposalConflict) {
			return models.DocumentChangeProposal{}, patchErr
		}
		proposalStatus = models.DocumentProposalStatusConflicted
		patch["patch_status"] = models.DocumentProposalStatusConflicted
		patch["conflict_reason"] = "target section not found"
	} else {
		preview = patchedPreview
		patch["patch_status"] = "ready"
	}

	var baseRevisionID *uuid.UUID
	if input.currentRevision != nil {
		baseRevisionID = &input.currentRevision.ID
	}
	return models.DocumentChangeProposal{
		DocumentID:      input.doc.ID,
		BaseRevisionID:  baseRevisionID,
		SessionID:       sessionID,
		PlanID:          &input.plan.ID,
		Status:          proposalStatus,
		OperationType:   operation,
		PatchJSON:       mustMarshalMap(patch),
		PreviewMarkdown: preview,
		Summary:         proposalSummary(input.plan, operation),
		EvidenceRefs:    evidenceRefs,
		CreatedBy:       input.userID,
	}, nil
}
