package doccreation

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestSourceProjectIDsFromPatch(t *testing.T) {
	first := uuid.NewString()
	second := uuid.NewString()
	raw := mustMarshalMap(map[string]any{
		"source_project_ids": []string{" " + first + " ", second, first, ""},
	})

	got := sourceProjectIDsFromPatch(raw)

	if len(got) != 2 {
		t.Fatalf("got %v want two ids", got)
	}
	if got[0] != first || got[1] != second {
		t.Fatalf("got %v want [%s %s]", got, first, second)
	}
}

func TestDiagramSetIDsFromPlanJSON(t *testing.T) {
	first := uuid.NewString()
	second := uuid.NewString()
	raw := mustMarshalMap(map[string]any{
		"diagram_set_ids": []string{" " + first + " ", second, first, ""},
	})

	got := diagramSetIDsFromPlanJSON(raw)

	if len(got) != 2 {
		t.Fatalf("got %v want two ids", got)
	}
	if got[0] != first || got[1] != second {
		t.Fatalf("got %v want [%s %s]", got, first, second)
	}
}

func TestSourceEvidenceRefs(t *testing.T) {
	projectID := uuid.NewString()

	raw := sourceEvidenceRefs([]string{projectID})

	var refs []map[string]string
	if err := json.Unmarshal([]byte(raw), &refs); err != nil {
		t.Fatalf("sourceEvidenceRefs returned invalid JSON: %v", err)
	}
	if len(refs) != 1 {
		t.Fatalf("got %v want one ref", refs)
	}
	if refs[0]["type"] != "project" || refs[0]["project_id"] != projectID {
		t.Fatalf("unexpected refs: %v", refs)
	}
	if refs[0]["citation_id"] != "wd-1" || refs[0]["label"] == "" || refs[0]["summary"] == "" {
		t.Fatalf("expected citation fields, got %v", refs[0])
	}
}

func TestGenerationEvidenceRefsIncludesTemplates(t *testing.T) {
	projectID := uuid.NewString()
	diagramSetID := uuid.NewString()
	template := &templateVersionRecord{
		ID:           uuid.New(),
		TemplateID:   uuid.New(),
		TemplateSlug: "prd",
		TemplateName: "PRD",
	}

	raw := generationEvidenceRefs([]string{projectID}, template, []string{diagramSetID})

	var refs []map[string]string
	if err := json.Unmarshal([]byte(raw), &refs); err != nil {
		t.Fatalf("generationEvidenceRefs returned invalid JSON: %v", err)
	}
	if len(refs) != 3 {
		t.Fatalf("got %v want three refs", refs)
	}
	if refs[1]["type"] != "document_template" || refs[1]["template_version_id"] != template.ID.String() {
		t.Fatalf("unexpected template ref: %v", refs)
	}
	if refs[2]["type"] != "diagram_set" || refs[2]["diagram_set_id"] != diagramSetID {
		t.Fatalf("unexpected diagram ref: %v", refs)
	}
	for index, ref := range refs {
		if ref["citation_id"] == "" || ref["title"] == "" || ref["reference"] == "" {
			t.Fatalf("ref %d missing citation card fields: %v", index, ref)
		}
	}
}

func TestEnsureCitationFootnotesInMarkdown(t *testing.T) {
	projectID := uuid.NewString()
	raw := generationEvidenceRefs([]string{projectID}, nil, nil)

	got := ensureCitationFootnotesInMarkdown("# 标题\n\n正文", raw)

	if !strings.Contains(got, "## 引用与证据") || !strings.Contains(got, "[^wd-1]") || !strings.Contains(got, "[^wd-1]:") {
		t.Fatalf("citation footnotes missing:\n%s", got)
	}
	again := ensureCitationFootnotesInMarkdown(got, raw)
	if strings.Count(again, "[^wd-1]:") != 1 {
		t.Fatalf("citation footnotes duplicated:\n%s", again)
	}
}

func TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist(t *testing.T) {
	if got := proposalNamespaceChain(nil); len(got) != 1 || got[0] != "doc" {
		t.Fatalf("proposalNamespaceChain(nil) = %v, want [doc]", got)
	}
	got := proposalNamespaceChain([]string{uuid.NewString()})
	if len(got) != 2 || got[0] != "doc" || got[1] != "draw" {
		t.Fatalf("proposalNamespaceChain(diagram) = %v, want [doc draw]", got)
	}
}
