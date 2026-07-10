package drawtools

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

func TestValidateDrawioXMLStructuralChecks(t *testing.T) {
	if _, err := ValidateDrawioXML(validDrawioXMLForTest()); err != nil {
		t.Fatalf("valid XML rejected: %v", err)
	}

	dup := strings.Replace(validDrawioXMLForTest(), `id="n2"`, `id="n1"`, 1)
	if _, err := ValidateDrawioXML(dup); err == nil || !strings.Contains(err.Error(), "duplicate") {
		t.Fatalf("duplicate id should fail, got %v", err)
	}

	badEdge := strings.Replace(validDrawioXMLForTest(), `target="n2"`, `target="missing"`, 1)
	if _, err := ValidateDrawioXML(badEdge); err == nil || !strings.Contains(err.Error(), "target") {
		t.Fatalf("bad edge target should fail, got %v", err)
	}

	badGeometry := strings.Replace(validDrawioXMLForTest(), `<mxGeometry x="220" y="40" width="140" height="54" as="geometry"/>`, ``, 1)
	if _, err := ValidateDrawioXML(badGeometry); err == nil || !strings.Contains(err.Error(), "mxGeometry") {
		t.Fatalf("missing geometry should fail, got %v", err)
	}

	overlap := strings.Replace(validDrawioXMLForTest(), `x="220" y="40"`, `x="50" y="45"`, 1)
	validation, err := ValidateDrawioXML(overlap)
	if err != nil {
		t.Fatalf("overlap should warn but not fail: %v", err)
	}
	if len(validation.Warnings) == 0 {
		t.Fatalf("expected overlap warning")
	}
}

func TestGenerateSourceToolDrawioDirectRepairsXML(t *testing.T) {
	provider := &fakeSequenceProvider{responses: []string{
		strings.Replace(validDrawioXMLForTest(), `target="n2"`, `target="missing"`, 1),
		validDrawioXMLForTest(),
	}}
	tool := &GenerateSourceTool{}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(context.Background(), map[string]any{
		"engine": "drawio",
		"intent": "画一个 10 个以上节点的服务调用图",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if provider.calls != 2 {
		t.Fatalf("provider calls = %d, want repair retry", provider.calls)
	}
	if !strings.Contains(provider.requests[0].SystemPrompt, "mxGeometry") || strings.Contains(provider.requests[0].SystemPrompt, "Semantic IR") {
		t.Fatalf("direct prompt should describe mxXML, got: %s", provider.requests[0].SystemPrompt)
	}
	if !strings.Contains(provider.requests[1].UserPrompt, "target") {
		t.Fatalf("repair prompt missing XML validation feedback: %s", provider.requests[1].UserPrompt)
	}
	res := out.(map[string]any)
	if _, ok := res["ir"]; ok {
		t.Fatalf("direct mode should not return ir: %+v", res)
	}
	source := res["source"].(string)
	if _, err := ValidateDrawioXML(source); err != nil {
		t.Fatalf("returned source invalid: %v", err)
	}
}

func TestModifySourceToolDrawioCellPatchesPreserveUnpatchedCells(t *testing.T) {
	current := validDrawioXMLForTest()
	beforeN2 := mustDrawioCellBlock(t, current, "n2")
	beforeN5 := mustDrawioCellBlock(t, current, "n5")
	beforeN10 := mustDrawioCellBlock(t, current, "n10")

	tool := &ModifySourceTool{}
	out, err := tool.Execute(context.Background(), map[string]any{
		"engine":         "drawio",
		"current_source": current,
		"instruction":    "把框选的 3 个节点改成红色，其中最后一个改名为完成",
		"cell_patches":   `[{"cell_id":"n1","style":{"fillColor":"#f8cecc","strokeColor":"#b85450"}},{"cell_id":"n3","style":{"fillColor":"#f8cecc"}},{"cell_id":"n4","style":{"fillColor":"#f8cecc"},"value":"完成"}]`,
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	res := out.(map[string]any)
	if res["modification_mode"] != "cell_patches" {
		t.Fatalf("modification mode = %v", res["modification_mode"])
	}
	source := res["source"].(string)
	if _, err := ValidateDrawioXML(source); err != nil {
		t.Fatalf("patched source invalid: %v", err)
	}
	if got := mustDrawioCellBlock(t, source, "n2"); got != beforeN2 {
		t.Fatalf("unpatched n2 changed\nbefore=%s\nafter=%s", beforeN2, got)
	}
	if got := mustDrawioCellBlock(t, source, "n5"); got != beforeN5 {
		t.Fatalf("unpatched n5 changed\nbefore=%s\nafter=%s", beforeN5, got)
	}
	if got := mustDrawioCellBlock(t, source, "n10"); got != beforeN10 {
		t.Fatalf("unpatched n10 changed\nbefore=%s\nafter=%s", beforeN10, got)
	}
	n1 := mustDrawioCellBlock(t, source, "n1")
	if !strings.Contains(n1, "fillColor=#f8cecc") || !strings.Contains(n1, "strokeColor=#b85450") {
		t.Fatalf("n1 style not patched: %s", n1)
	}
	n4 := mustDrawioCellBlock(t, source, "n4")
	if !strings.Contains(n4, `value="完成"`) {
		t.Fatalf("n4 value not patched: %s", n4)
	}
}

func TestModifySourceToolDrawioCellPatchesRejectUnknownCell(t *testing.T) {
	tool := &ModifySourceTool{}
	_, err := tool.Execute(context.Background(), map[string]any{
		"engine":         "drawio",
		"current_source": validDrawioXMLForTest(),
		"instruction":    "改颜色",
		"cell_patches":   `[{"cell_id":"missing","style":{"fillColor":"#f8cecc"}}]`,
	})
	if err == nil || !strings.Contains(err.Error(), "unknown cell_id") {
		t.Fatalf("unknown cell should fail, got %v", err)
	}
}

func TestModifySourceToolParametersAllowDiagramSetIDWithoutCurrentSource(t *testing.T) {
	tool := &ModifySourceTool{}

	var currentSourceRequired bool
	for _, param := range tool.Parameters() {
		if param.Name == "current_source" {
			currentSourceRequired = param.Required
			break
		}
	}
	if currentSourceRequired {
		t.Fatal("current_source should be optional when diagram_set_id is available")
	}

	if err := tool.Validate(map[string]any{
		"engine":         "drawio",
		"diagram_set_id": uuid.NewString(),
		"instruction":    "把 n1 改成红色",
	}); err != nil {
		t.Fatalf("Validate with diagram_set_id only: %v", err)
	}

	err := tool.Validate(map[string]any{
		"engine":      "drawio",
		"instruction": "把 n1 改成红色",
	})
	if err == nil || !strings.Contains(err.Error(), "current_source or diagram_set_id is required") {
		t.Fatalf("Validate without source identifiers should fail, got %v", err)
	}
}

func TestModifySourceToolDrawioCellPatchesPreferPersistedSource(t *testing.T) {
	db := newDiagramTestDB(t)
	service := diagramset.NewService(diagramset.NewGormRepository(db))
	tool := &ModifySourceTool{DiagramService: service}

	userID := uuid.New()
	diagramID := uuid.New()
	current := validDrawioXMLForTest()
	if err := db.Create(&models.DiagramSet{
		ID:              diagramID,
		Name:            "权威源码图",
		Engine:          "drawio",
		Source:          current,
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceUser,
		Status:          "draft",
		OwnerID:         userID,
		Visibility:      models.VisibilityPrivate,
		LatestVersionNo: 1,
	}).Error; err != nil {
		t.Fatalf("seed diagram set: %v", err)
	}

	polluted := strings.Replace(current, `id="n2"`, `id="n1"`, 1)
	out, err := tool.Execute(agent.WithActorUserID(context.Background(), userID), map[string]any{
		"engine":         "drawio",
		"diagram_set_id": diagramID.String(),
		"current_source": polluted,
		"instruction":    "把 n1 改成红色",
		"cell_patches":   `[{"cell_id":"n1","style":{"fillColor":"#f8cecc","strokeColor":"#b85450"}}]`,
	})
	if err != nil {
		t.Fatalf("Execute should ignore polluted current_source when persisted source is available: %v", err)
	}

	res := out.(map[string]any)
	source := res["source"].(string)
	if _, err := ValidateDrawioXML(source); err != nil {
		t.Fatalf("patched source invalid: %v", err)
	}
	if count := strings.Count(source, `id="n1"`); count != 1 {
		t.Fatalf("source should come from persisted clean XML, n1 count = %d", count)
	}
	n1 := mustDrawioCellBlock(t, source, "n1")
	if !strings.Contains(n1, "fillColor=#f8cecc") || !strings.Contains(n1, "strokeColor=#b85450") {
		t.Fatalf("n1 style not patched from persisted source: %s", n1)
	}
}

func mustDrawioCellBlock(t *testing.T, source, id string) string {
	t.Helper()
	start, _, tag, err := findDrawioCellStartTag(source, id)
	if err != nil {
		t.Fatalf("find cell %s: %v", id, err)
	}
	if strings.HasSuffix(tag, "/>") {
		return tag
	}
	closeIdx := strings.Index(source[start:], "</mxCell>")
	if closeIdx < 0 {
		t.Fatalf("cell %s missing close tag", id)
	}
	return source[start : start+closeIdx+len("</mxCell>")]
}

func validDrawioXMLForTest() string {
	return `<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" guides="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1400" pageHeight="900">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="n1" parent="1" vertex="1" value="入口" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n2" parent="1" vertex="1" value="认证" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;">
          <mxGeometry x="220" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n3" parent="1" vertex="1" value="网关" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;">
          <mxGeometry x="400" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n4" parent="1" vertex="1" value="订单" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="580" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n5" parent="1" vertex="1" value="库存" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;">
          <mxGeometry x="760" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n6" parent="1" vertex="1" value="支付" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;">
          <mxGeometry x="40" y="180" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n7" parent="1" vertex="1" value="风控" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="220" y="180" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n8" parent="1" vertex="1" value="通知" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;">
          <mxGeometry x="400" y="180" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n9" parent="1" vertex="1" value="审计" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;">
          <mxGeometry x="580" y="180" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n10" parent="1" vertex="1" value="归档" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="760" y="180" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`
}
