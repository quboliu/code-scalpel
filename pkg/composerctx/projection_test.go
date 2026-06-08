package composerctx

import (
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestProjectReferenceContext_RendersInInputOrderAndReportsProjectedInputs(t *testing.T) {
	docID := uuid.NewString()
	emptyID := uuid.NewString()
	omittedID := uuid.NewString()
	projectID := uuid.NewString()

	result := Result{
		Handles: []HandleReference{{
			Kind:    RefKindCodeset,
			ID:      projectID,
			InputID: projectID,
			Title:   "Code Scalpel",
			Name:    "project_id",
			Value:   projectID,
		}},
		InlineBlocks: []InlineBlock{
			{
				Kind:      RefKindDocument,
				ID:        docID,
				InputID:   docID,
				Title:     "设计说明",
				Body:      "正文",
				Truncated: true,
			},
			{
				Kind:    RefKindDiagramSet,
				ID:      emptyID,
				InputID: emptyID,
				Title:   "空图",
			},
			{
				Kind:       RefKindWritingParadigm,
				ID:         omittedID,
				InputID:    omittedID,
				Title:      "长范式",
				Omitted:    true,
				OmitReason: DropReasonBudgetExhausted,
			},
		},
	}

	projection := ProjectReferenceContext(result, []Reference{
		{Kind: RefKindDocument, ID: docID, Label: "doc"},
		{Kind: RefKindCodeset, ID: projectID, Label: "repo"},
		{Kind: RefKindDiagramSet, ID: emptyID, Label: "empty"},
		{Kind: RefKindWritingParadigm, ID: omittedID, Label: "long"},
		{Kind: RefKindDiagramParadigm, ID: uuid.NewString(), Label: "dropped"},
	})
	got := projection.Text

	docIdx := strings.Index(got, "## [document] 设计说明")
	handleIdx := strings.Index(got, "project_id="+projectID)
	emptyIdx := strings.Index(got, "[diagram_set] 空图 —— （正文为空）")
	omittedIdx := strings.Index(got, "[writing_paradigm] 长范式 —— （已达本轮引用注入总额上限，正文省略）")
	if docIdx < 0 || handleIdx < 0 || emptyIdx < 0 || omittedIdx < 0 {
		t.Fatalf("projection missing expected fragments: %q", got)
	}
	if !(docIdx < handleIdx && handleIdx < emptyIdx && emptyIdx < omittedIdx) {
		t.Fatalf("projection should follow input order: %q", got)
	}
	if !strings.Contains(got, "…（正文超长，已截断）") {
		t.Fatalf("truncation marker missing: %q", got)
	}

	if len(projection.Inputs) != 4 {
		t.Fatalf("projected inputs = %+v, want 4 successful input refs", projection.Inputs)
	}
	for i, input := range projection.Inputs {
		if input.Index != i {
			t.Fatalf("projected input %d index = %d, want %d", i, input.Index, i)
		}
	}
}

func TestProjectReferenceContext_RendersInputlessFallbacks(t *testing.T) {
	result := Result{
		Handles: []HandleReference{{
			Kind:  RefKindCodeset,
			ID:    uuid.NewString(),
			Title: "Fallback Repo",
			Name:  "project_id",
			Value: uuid.NewString(),
		}},
		InlineBlocks: []InlineBlock{{
			Kind:  RefKindDocument,
			ID:    uuid.NewString(),
			Title: "Fallback Doc",
			Body:  "正文",
		}},
	}

	projection := ProjectReferenceContext(result, nil)
	if !strings.Contains(projection.Text, "Fallback Repo") ||
		!strings.Contains(projection.Text, "Fallback Doc") {
		t.Fatalf("inputless projection missing fallbacks: %q", projection.Text)
	}
	if len(projection.Inputs) != 0 {
		t.Fatalf("inputless fallbacks should not report input refs: %+v", projection.Inputs)
	}
}
