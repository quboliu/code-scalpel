package drawtools

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
)

// nativeExcalidrawSceneForTest is a hand-constructed *fully native* Excalidraw
// scene — the shape produced by the frontend's official
// convertToExcalidrawElements, NOT the LLM skeleton. arrow1's `points` array
// is deliberately irregular (as if a user hand-dragged the bend points),
// which is exactly the kind of field a "zero precision loss" patch must never
// touch or reformat.
func nativeExcalidrawSceneForTest() string {
	return `{
  "type": "excalidraw",
  "version": 2,
  "source": "studio",
  "elements": [
    {"id":"n1","type":"rectangle","x":100,"y":40,"width":160,"height":60,"backgroundColor":"#b2f2bb","strokeColor":"#2f9e44","seed":123456789,"versionNonce":987654321,"roundness":{"type":3},"boundElements":[{"id":"n1-text","type":"text"}]},
    {"id":"n1-text","type":"text","x":110,"y":55,"width":140,"height":25,"text":"步骤一","originalText":"步骤一","seed":22222,"containerId":"n1"},
    {"id":"n2","type":"rectangle","x":400,"y":40,"width":160,"height":60,"backgroundColor":"#a5d8ff","strokeColor":"#1971c2","seed":55555},
    {"id":"arrow1","type":"arrow","x":260,"y":70,"width":140,"height":0,"points":[[0,0],[12.345,67.891],[40.1,-5.6],[100.0006,3.14159]],"seed":777777,"startBinding":{"elementId":"n1","focus":0.1,"gap":4},"endBinding":{"elementId":"n2","focus":-0.2,"gap":6}}
  ],
  "appState": {"viewBackgroundColor":"#ffffff"}
}`
}

// skeletonExcalidrawSceneForTest is the LLM-facing skeleton shape (label.text
// / start.id / end.id), the other of the two current_source shapes the
// backend must accept.
func skeletonExcalidrawSceneForTest() string {
	return `{"type":"excalidraw","elements":[
  {"type":"rectangle","id":"n1","x":100,"y":40,"width":160,"height":60,"label":{"text":"步骤一"},"backgroundColor":"#b2f2bb"},
  {"type":"rectangle","id":"n2","x":400,"y":40,"width":160,"height":60,"backgroundColor":"#a5d8ff"},
  {"type":"arrow","id":"arrow1","x":260,"y":70,"width":140,"height":0,"start":{"id":"n1"},"end":{"id":"n2"},"label":{"text":"下一步"}}
]}`
}

func mustExcalidrawElementRaw(t *testing.T, source, id string) json.RawMessage {
	t.Helper()
	_, elements, err := parseExcalidrawSceneRaw(source)
	if err != nil {
		t.Fatalf("parse scene: %v", err)
	}
	idx, err := findExcalidrawElementIndex(elements, id)
	if err != nil {
		t.Fatalf("find element %s: %v", id, err)
	}
	return elements[idx]
}

// mustExcalidrawPointsStrings decodes raw's "points" field and returns each
// coordinate's *original textual representation* (via json.Number.String()),
// so callers can assert exact preservation rather than float64-rounded
// equality.
func mustExcalidrawPointsStrings(t *testing.T, raw json.RawMessage) []string {
	t.Helper()
	m, err := decodeExcalidrawElementMap(raw)
	if err != nil {
		t.Fatalf("decode element: %v", err)
	}
	pointsRaw, ok := m["points"].([]any)
	if !ok {
		t.Fatalf("element has no points array: %s", raw)
	}
	var out []string
	for _, p := range pointsRaw {
		pair, ok := p.([]any)
		if !ok {
			t.Fatalf("points entry is not an array: %v", p)
		}
		for _, n := range pair {
			num, ok := n.(json.Number)
			if !ok {
				t.Fatalf("points value is not json.Number (precision guarantee broken): %v (%T)", n, n)
			}
			out = append(out, num.String())
		}
	}
	return out
}

// TestApplyExcalidrawElementPatchesPreservesUnrelatedElementsByteForByte is
// the core "zero precision loss" regression test: patching one element must
// leave every OTHER element's raw JSON byte-for-byte identical, including
// arrow1's irregular hand-adjusted points array. Mirrors the drawio sibling
// TestModifySourceToolDrawioCellPatchesPreserveUnpatchedCells.
func TestApplyExcalidrawElementPatchesPreservesUnrelatedElementsByteForByte(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	beforeN1 := string(mustExcalidrawElementRaw(t, current, "n1"))
	beforeN1Text := string(mustExcalidrawElementRaw(t, current, "n1-text"))
	beforeArrow1 := string(mustExcalidrawElementRaw(t, current, "arrow1"))

	out, err := applyExcalidrawElementPatches(current, `[{"op":"style","id":"n2","changes":{"backgroundColor":"#ff0000"}}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}

	if got := string(mustExcalidrawElementRaw(t, out, "n1")); got != beforeN1 {
		t.Fatalf("unpatched n1 changed\nbefore=%s\nafter=%s", beforeN1, got)
	}
	if got := string(mustExcalidrawElementRaw(t, out, "n1-text")); got != beforeN1Text {
		t.Fatalf("unpatched n1-text changed\nbefore=%s\nafter=%s", beforeN1Text, got)
	}
	if got := string(mustExcalidrawElementRaw(t, out, "arrow1")); got != beforeArrow1 {
		t.Fatalf("unpatched arrow1 changed byte-for-byte\nbefore=%s\nafter=%s", beforeArrow1, got)
	}

	n2 := string(mustExcalidrawElementRaw(t, out, "n2"))
	if !strings.Contains(n2, `"backgroundColor":"#ff0000"`) {
		t.Fatalf("n2 style not patched: %s", n2)
	}
}

// TestApplyExcalidrawElementPatchesPreservesPointsPrecisionOnPatchedElement
// covers the harder case: patching a field on arrow1 itself (which also
// carries the irregular points array) must not reformat/round the untouched
// points values, even though that element's JSON does get fully
// decoded+re-encoded as part of applying the patch.
func TestApplyExcalidrawElementPatchesPreservesPointsPrecisionOnPatchedElement(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	before := mustExcalidrawPointsStrings(t, mustExcalidrawElementRaw(t, current, "arrow1"))

	out, err := applyExcalidrawElementPatches(current, `[{"op":"style","id":"arrow1","changes":{"strokeColor":"#e03131"}}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}
	after := mustExcalidrawPointsStrings(t, mustExcalidrawElementRaw(t, out, "arrow1"))

	if len(before) != len(after) {
		t.Fatalf("points length changed: before=%v after=%v", before, after)
	}
	for i := range before {
		if before[i] != after[i] {
			t.Fatalf("points[%d] precision lost: before=%s after=%s (full before=%v after=%v)", i, before[i], after[i], before, after)
		}
	}

	arrow1 := string(mustExcalidrawElementRaw(t, out, "arrow1"))
	if !strings.Contains(arrow1, `"strokeColor":"#e03131"`) {
		t.Fatalf("arrow1 style not patched: %s", arrow1)
	}
}

func TestApplyExcalidrawElementPatchesTextNativeUpdatesBoundTextChild(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"text","id":"n1","text":"完成"}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}

	n1 := string(mustExcalidrawElementRaw(t, out, "n1"))
	if strings.Contains(n1, "完成") {
		t.Fatalf("text op on native container should edit the bound text child, not the container itself: %s", n1)
	}
	n1Text := string(mustExcalidrawElementRaw(t, out, "n1-text"))
	if !strings.Contains(n1Text, `"text":"完成"`) || !strings.Contains(n1Text, `"originalText":"完成"`) {
		t.Fatalf("bound text child not updated: %s", n1Text)
	}
}

func TestApplyExcalidrawElementPatchesTextSkeletonUpdatesLabel(t *testing.T) {
	current := skeletonExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"text","id":"n1","text":"完成"}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}
	n1 := string(mustExcalidrawElementRaw(t, out, "n1"))
	if !strings.Contains(n1, `"label":{"text":"完成"}`) {
		t.Fatalf("skeleton label.text not updated: %s", n1)
	}
}

func TestApplyExcalidrawElementPatchesTextOnBareTextElement(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"text","id":"n1-text","text":"改到底"}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}
	n1Text := string(mustExcalidrawElementRaw(t, out, "n1-text"))
	if !strings.Contains(n1Text, `"text":"改到底"`) {
		t.Fatalf("direct text element not updated: %s", n1Text)
	}
}

func TestApplyExcalidrawElementPatchesMoveShiftsBoundTextByDelta(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"move","id":"n1","x":300,"y":120}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}
	n1, err := decodeExcalidrawElementMap(mustExcalidrawElementRaw(t, out, "n1"))
	if err != nil {
		t.Fatalf("decode n1: %v", err)
	}
	if x, _ := numberField(n1, "x"); x != 300 {
		t.Fatalf("n1.x = %v, want 300", x)
	}
	if y, _ := numberField(n1, "y"); y != 120 {
		t.Fatalf("n1.y = %v, want 120", y)
	}

	// n1 moved from (100,40) to (300,120): dx=200, dy=80. n1-text was at
	// (110,55) and should follow by the same delta -> (310,135).
	n1Text, err := decodeExcalidrawElementMap(mustExcalidrawElementRaw(t, out, "n1-text"))
	if err != nil {
		t.Fatalf("decode n1-text: %v", err)
	}
	if x, _ := numberField(n1Text, "x"); x != 310 {
		t.Fatalf("n1-text.x = %v, want 310 (container moved dx=200)", x)
	}
	if y, _ := numberField(n1Text, "y"); y != 135 {
		t.Fatalf("n1-text.y = %v, want 135 (container moved dy=80)", y)
	}
}

func TestApplyExcalidrawElementPatchesAdd(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"add","skeleton":{"type":"rectangle","id":"n9","x":0,"y":0,"width":120,"height":60,"label":{"text":"新节点"}}}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}
	n9 := string(mustExcalidrawElementRaw(t, out, "n9"))
	if !strings.Contains(n9, `"label":{"text":"新节点"}`) {
		t.Fatalf("added skeleton element not present as-is: %s", n9)
	}

	if _, err := applyExcalidrawElementPatches(current, `[{"op":"add","skeleton":{"type":"rectangle","id":"n1","x":0,"y":0}}]`); err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("add with a duplicate id should fail, got %v", err)
	}
}

func TestApplyExcalidrawElementPatchesDeleteCleansBoundElementsReference(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"delete","id":"n1-text"}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches: %v", err)
	}
	_, elements, err := parseExcalidrawSceneRaw(out)
	if err != nil {
		t.Fatalf("parse patched scene: %v", err)
	}
	if _, err := findExcalidrawElementIndex(elements, "n1-text"); err == nil {
		t.Fatalf("deleted element n1-text should no longer be found")
	}
	n1 := string(mustExcalidrawElementRaw(t, out, "n1"))
	if strings.Contains(n1, "n1-text") {
		t.Fatalf("n1.boundElements should no longer reference deleted n1-text: %s", n1)
	}
}

func TestApplyExcalidrawElementPatchesDeleteToleratesDanglingArrowBinding(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	// Deleting a shape referenced by arrow1's startBinding must not error out
	// -- per task spec, a dangling binding is the user's own doing, not ours
	// to repair, and must not block the rest of the patch set.
	out, err := applyExcalidrawElementPatches(current, `[{"op":"delete","id":"n1"}]`)
	if err != nil {
		t.Fatalf("delete should tolerate dangling arrow binding, got error: %v", err)
	}
	arrow1 := string(mustExcalidrawElementRaw(t, out, "arrow1"))
	if !strings.Contains(arrow1, `"elementId":"n1"`) {
		t.Fatalf("arrow1 startBinding should be left as-is (dangling), got: %s", arrow1)
	}
}

func TestApplyExcalidrawElementPatchesRejectUnknownID(t *testing.T) {
	_, err := applyExcalidrawElementPatches(nativeExcalidrawSceneForTest(), `[{"op":"style","id":"missing","changes":{"backgroundColor":"#fff"}}]`)
	if err == nil || !strings.Contains(err.Error(), "unknown id") {
		t.Fatalf("unknown id should fail, got %v", err)
	}
}

func TestApplyExcalidrawElementPatchesRejectsInvalidFinalScene(t *testing.T) {
	// A skeleton missing "type" produces an element without a type field,
	// which must fail the post-patch legality check -- and the whole patch
	// set must be rejected (no partial application), same principle as
	// ValidateDrawioXML rejecting an invalid patched XML wholesale.
	_, err := applyExcalidrawElementPatches(nativeExcalidrawSceneForTest(), `[{"op":"add","skeleton":{"id":"n9","x":0,"y":0}}]`)
	if err == nil || !strings.Contains(err.Error(), "missing type") {
		t.Fatalf("adding an element without type should fail final validation, got %v", err)
	}

	// The rejected call above must not have mutated anything global / leaked
	// state: applying a valid patch against the same pristine fixture string
	// afterwards must still succeed cleanly.
	current := nativeExcalidrawSceneForTest()
	if _, err := applyExcalidrawElementPatches(current, `[{"op":"style","id":"n2","changes":{"backgroundColor":"#000000"}}]`); err != nil {
		t.Fatalf("valid patch after an earlier rejected call should still apply cleanly: %v", err)
	}
}

func TestApplyExcalidrawElementPatchesAcceptsSkeletonCurrentSource(t *testing.T) {
	current := skeletonExcalidrawSceneForTest()
	out, err := applyExcalidrawElementPatches(current, `[{"op":"style","id":"n2","changes":{"backgroundColor":"#ff0000"}},{"op":"move","id":"n1","x":50,"y":10}]`)
	if err != nil {
		t.Fatalf("applyExcalidrawElementPatches on skeleton current_source: %v", err)
	}
	if err := ValidateExcalidrawScene(out); err != nil {
		t.Fatalf("patched skeleton scene invalid: %v", err)
	}
	n2 := string(mustExcalidrawElementRaw(t, out, "n2"))
	if !strings.Contains(n2, `"backgroundColor":"#ff0000"`) {
		t.Fatalf("n2 not patched: %s", n2)
	}
	arrow1 := string(mustExcalidrawElementRaw(t, out, "arrow1"))
	if !strings.Contains(arrow1, `"start":{"id":"n1"}`) || !strings.Contains(arrow1, `"end":{"id":"n2"}`) {
		t.Fatalf("skeleton arrow start/end refs should be untouched: %s", arrow1)
	}
}

func TestValidateExcalidrawSceneRejectsDuplicateIDs(t *testing.T) {
	dup := strings.Replace(nativeExcalidrawSceneForTest(), `"id":"n2"`, `"id":"n1"`, 1)
	if err := ValidateExcalidrawScene(dup); err == nil || !strings.Contains(err.Error(), "duplicate") {
		t.Fatalf("duplicate id should fail validation, got %v", err)
	}
}

func TestExcalidrawElementFormatClassification(t *testing.T) {
	native := mustExcalidrawElementRaw(t, nativeExcalidrawSceneForTest(), "n1")
	if got := ExcalidrawElementFormat(native); got != "native" {
		t.Fatalf("native rectangle classified as %q, want native", got)
	}
	skeleton := mustExcalidrawElementRaw(t, skeletonExcalidrawSceneForTest(), "n1")
	if got := ExcalidrawElementFormat(skeleton); got != "skeleton" {
		t.Fatalf("skeleton rectangle classified as %q, want skeleton", got)
	}
	bareText := json.RawMessage(`{"id":"t1","type":"text","text":"hi","x":0,"y":0}`)
	if got := ExcalidrawElementFormat(bareText); got != "unknown" {
		t.Fatalf("bare text element (neither marker set) classified as %q, want unknown", got)
	}
}

func TestExtractExcalidrawDecisionSummaryHidesRenderOnlyFieldsNativeInput(t *testing.T) {
	items, err := ExtractExcalidrawDecisionSummary(nativeExcalidrawSceneForTest())
	if err != nil {
		t.Fatalf("ExtractExcalidrawDecisionSummary: %v", err)
	}
	formatted := formatExcalidrawDecisionSummary(items)
	for _, leaky := range []string{"seed", "points", "boundElements", "versionNonce", "originalText", "startBinding", "endBinding"} {
		if strings.Contains(formatted, leaky) {
			t.Fatalf("decision summary leaked render-only field %q:\n%s", leaky, formatted)
		}
	}
	if !strings.Contains(formatted, `text="步骤一"`) {
		t.Fatalf("summary should resolve n1's bound text via boundElements, got:\n%s", formatted)
	}
	if !strings.Contains(formatted, "id=arrow1") || !strings.Contains(formatted, "type=arrow") {
		t.Fatalf("summary should include arrow1, got:\n%s", formatted)
	}
}

func TestExtractExcalidrawDecisionSummaryHandlesSkeletonInput(t *testing.T) {
	items, err := ExtractExcalidrawDecisionSummary(skeletonExcalidrawSceneForTest())
	if err != nil {
		t.Fatalf("ExtractExcalidrawDecisionSummary: %v", err)
	}
	formatted := formatExcalidrawDecisionSummary(items)
	if !strings.Contains(formatted, `text="步骤一"`) {
		t.Fatalf("summary should resolve n1's label.text in skeleton format, got:\n%s", formatted)
	}
	if !strings.Contains(formatted, `text="下一步"`) {
		t.Fatalf("summary should resolve arrow1's label.text in skeleton format, got:\n%s", formatted)
	}
}

// ---------------------------------------------------------------------------
// ModifySourceTool integration-level tests (mirrors the drawio
// TestModifySourceToolDrawioCellPatches* suite).
// ---------------------------------------------------------------------------

func TestModifySourceToolExcalidrawElementPatchesPreserveUnpatchedElements(t *testing.T) {
	current := nativeExcalidrawSceneForTest()
	beforeArrow1 := string(mustExcalidrawElementRaw(t, current, "arrow1"))

	tool := &ModifySourceTool{}
	out, err := tool.Execute(context.Background(), map[string]any{
		"engine":          "excalidraw",
		"current_source":  current,
		"instruction":     "把 n2 改成红色",
		"element_patches": `[{"op":"style","id":"n2","changes":{"backgroundColor":"#ff0000"}}]`,
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	res := out.(map[string]any)
	if res["modification_mode"] != "element_patches" {
		t.Fatalf("modification_mode = %v", res["modification_mode"])
	}
	source := res["source"].(string)
	if err := ValidateExcalidrawScene(source); err != nil {
		t.Fatalf("patched source invalid: %v", err)
	}
	if got := string(mustExcalidrawElementRaw(t, source, "arrow1")); got != beforeArrow1 {
		t.Fatalf("unpatched arrow1 changed\nbefore=%s\nafter=%s", beforeArrow1, got)
	}
	n2 := string(mustExcalidrawElementRaw(t, source, "n2"))
	if !strings.Contains(n2, `"backgroundColor":"#ff0000"`) {
		t.Fatalf("n2 not patched: %s", n2)
	}
}

func TestModifySourceToolExcalidrawElementPatchesRejectUnknownID(t *testing.T) {
	tool := &ModifySourceTool{}
	_, err := tool.Execute(context.Background(), map[string]any{
		"engine":          "excalidraw",
		"current_source":  nativeExcalidrawSceneForTest(),
		"instruction":     "改颜色",
		"element_patches": `[{"op":"style","id":"missing","changes":{"backgroundColor":"#f00"}}]`,
	})
	if err == nil || !strings.Contains(err.Error(), "unknown id") {
		t.Fatalf("unknown id should fail, got %v", err)
	}
}

func TestModifySourceToolExcalidrawAcceptsSkeletonCurrentSourceWithElementPatches(t *testing.T) {
	tool := &ModifySourceTool{}
	out, err := tool.Execute(context.Background(), map[string]any{
		"engine":          "excalidraw",
		"current_source":  skeletonExcalidrawSceneForTest(),
		"instruction":     "把 n1 文字改成完成",
		"element_patches": `[{"op":"text","id":"n1","text":"完成"}]`,
	})
	if err != nil {
		t.Fatalf("Execute with skeleton current_source: %v", err)
	}
	res := out.(map[string]any)
	source := res["source"].(string)
	n1 := string(mustExcalidrawElementRaw(t, source, "n1"))
	if !strings.Contains(n1, `"label":{"text":"完成"}`) {
		t.Fatalf("n1 label.text not patched: %s", n1)
	}
}

// TestModifySourceToolExcalidrawFallsBackToSkeletonSummaryLLM covers task
// spec step 3: without element_patches, the tool must call the LLM with a
// *decision summary* (not the full native current_source), so raw render-only
// content (the fixture's distinctive seed value / points coordinates) never
// reaches the prompt.
func TestModifySourceToolExcalidrawFallsBackToSkeletonSummaryLLM(t *testing.T) {
	provider := &fakeSequenceProvider{responses: []string{
		`{"type":"excalidraw","elements":[{"type":"rectangle","id":"n1","x":100,"y":40,"width":160,"height":60,"label":{"text":"完成"}}]}`,
	}}
	tool := &ModifySourceTool{}
	tool.SetLLMProvider(provider, "test-model")

	out, err := tool.Execute(context.Background(), map[string]any{
		"engine":         "excalidraw",
		"current_source": nativeExcalidrawSceneForTest(),
		"instruction":    "把 n1 文字改成完成",
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if provider.calls != 1 {
		t.Fatalf("expected exactly one LLM call, got %d", provider.calls)
	}
	prompt := provider.requests[0].UserPrompt
	if !strings.Contains(prompt, "决策摘要") {
		t.Fatalf("prompt should present a decision summary, got: %s", prompt)
	}
	if strings.Contains(prompt, "123456789") || strings.Contains(prompt, "12.345") {
		t.Fatalf("prompt leaked raw native fixture content (seed/points) instead of a summary: %s", prompt)
	}
	res := out.(map[string]any)
	if _, ok := res["modification_mode"]; ok {
		t.Fatalf("skeleton LLM fallback should not report modification_mode: %+v", res)
	}
	source := res["source"].(string)
	if !strings.Contains(source, `"label":{"text":"完成"}`) {
		t.Fatalf("returned skeleton source missing expected edit: %s", source)
	}
}

func TestModifySourceToolParametersIncludeElementPatchesForExcalidraw(t *testing.T) {
	tool := &ModifySourceTool{}
	var found bool
	for _, param := range tool.Parameters() {
		if param.Name == "element_patches" {
			found = true
			if param.Required {
				t.Fatalf("element_patches should be optional")
			}
		}
	}
	if !found {
		t.Fatalf("Parameters() should declare element_patches")
	}
}
