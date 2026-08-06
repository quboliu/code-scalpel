package doccreation

import "github.com/quboliu/code-scalpel/backend/internal/models"

type proposalPreviewEnrichmentInput struct {
	operation    string
	preview      string
	diagramRefs  []diagramReference
	evidenceRefs string
}

func enrichProposalPreview(input proposalPreviewEnrichmentInput) string {
	if input.operation == models.DocumentProposalOpReplaceRange {
		return input.preview
	}
	preview := ensureDiagramBlocksInMarkdown(input.preview, input.diagramRefs)
	return ensureCitationFootnotesInMarkdown(preview, input.evidenceRefs)
}
