package doccreation

import (
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestEnrichProposalPreviewAddsDiagramBlocksAndCitationFootnotes(t *testing.T) {
	evidenceRefs := generationEvidenceRefs([]string{"project-1"}, nil, nil)
	got := enrichProposalPreview(proposalPreviewEnrichmentInput{
		operation: models.DocumentProposalOpReplaceDocument,
		preview:   "# Draft\n\n正文",
		diagramRefs: []diagramReference{{
			ID:     "diagram-1",
			Name:   "流程图",
			Engine: "mermaid",
			Source: "flowchart TD\nA-->B",
		}},
		evidenceRefs: evidenceRefs,
	})

	if !strings.Contains(got, "workbench-doc-diagram: diagram-1") {
		t.Fatalf("diagram block missing:\n%s", got)
	}
	if !strings.Contains(got, "## 引用与证据") || !strings.Contains(got, "[^wd-1]:") {
		t.Fatalf("citation footnotes missing:\n%s", got)
	}
}

func TestEnrichProposalPreviewSkipsReplaceRange(t *testing.T) {
	preview := "只替换这一小段"
	got := enrichProposalPreview(proposalPreviewEnrichmentInput{
		operation:    models.DocumentProposalOpReplaceRange,
		preview:      preview,
		diagramRefs:  []diagramReference{{ID: "diagram-1", Source: "flowchart TD\nA-->B"}},
		evidenceRefs: generationEvidenceRefs([]string{"project-1"}, nil, []string{"diagram-1"}),
	})

	if got != preview {
		t.Fatalf("replace_range preview = %q, want original %q", got, preview)
	}
}
