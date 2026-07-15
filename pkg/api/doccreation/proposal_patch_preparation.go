package doccreation

type proposalPatchPreparation struct {
	operation      string
	diagramSetIDs  []string
	diagramUsages  []map[string]any
	previewSource  proposalPreviewSource
	preview        string
	markdownPatch  markdownPatchDocument
	patchedPreview string
	patchErr       error
	evidenceRefs   string
}

func prepareProposalPatch(input proposalBuildInput) proposalPatchPreparation {
	operation := operationTypeForIntent(input.plan.OperationIntent)
	diagramSetIDs := diagramReferenceIDs(input.diagramRefs)
	diagramUsages := diagramUsagesForDiagramReferences(input.diagramRefs)
	previewSource := proposalPreviewSourceForBuild(input, operation)
	evidenceRefs := generationEvidenceRefs(input.sourceProjectIDs, input.template, diagramSetIDs)

	preview := enrichProposalPreview(proposalPreviewEnrichmentInput{
		operation:    operation,
		preview:      previewSource.markdown,
		diagramRefs:  input.diagramRefs,
		evidenceRefs: evidenceRefs,
	})
	markdownPatch, patchedPreview, patchErr := buildMarkdownPatchForProposal(input.plan, input.doc, operation, preview, input.template, input.diagramRefs)

	return proposalPatchPreparation{
		operation:      operation,
		diagramSetIDs:  diagramSetIDs,
		diagramUsages:  diagramUsages,
		previewSource:  previewSource,
		preview:        preview,
		markdownPatch:  markdownPatch,
		patchedPreview: patchedPreview,
		patchErr:       patchErr,
		evidenceRefs:   evidenceRefs,
	}
}

func (p proposalPatchPreparation) envelopeInput(input proposalBuildInput) proposalPatchEnvelopeInput {
	return proposalPatchEnvelopeInput{
		metadata: proposalPatchMetadata{
			operation:          p.operation,
			plan:               input.plan,
			sourceProjectIDs:   input.sourceProjectIDs,
			diagramSetIDs:      p.diagramSetIDs,
			diagramUsages:      p.diagramUsages,
			template:           input.template,
			previewSource:      p.previewSource,
			resolvedReferences: input.paradigmReferenceContext.ResolvedReferences,
		},
		preview:        p.preview,
		markdownPatch:  p.markdownPatch,
		patchedPreview: p.patchedPreview,
		patchErr:       p.patchErr,
	}
}
