package drawtools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// This file mirrors drawio_xml.go's applyDrawioCellPatches / applyDrawioCellPatch
// pattern for excalidraw, adapted for JSON elements instead of XML cells.
//
// The hard constraint driving every design choice here (per the task spec):
// zero precision/fidelity loss. A hand-adjusted arrow's `points` array, or any
// other field on an element the caller did NOT ask to touch, must survive a
// patch round-trip byte-for-byte (in JSON-value terms). We achieve this by
// never decoding elements we don't touch: the scene is parsed as a top-level
// map of json.RawMessage plus an `elements []json.RawMessage` slice, so an
// untouched element's raw bytes pass straight through unmarshal -> marshal.
// Only the specific element(s) named by a patch are decoded (with
// json.Decoder.UseNumber() so untouched numeric fields on that SAME element,
// e.g. its points array, keep their original textual representation) and
// selectively mutated.

// ---------------------------------------------------------------------------
// Skeleton vs native format detection (task spec step 1).
//
// Persisted excalidraw source is not guaranteed to be one format: the backend
// teaches the LLM to emit a "skeleton" (label.text / start.id / end.id), but
// due to a frontend onChange timing race the persisted current_source can
// also already be the fully-converted native Excalidraw element format
// (boundElements / points / seed / no label|start|end). Every function below
// must accept either shape rather than assume one.
// ---------------------------------------------------------------------------

// excalidrawFormatProbe is the minimal set of fields needed to classify a
// single decoded element as native vs skeleton without a full schema.
type excalidrawFormatProbe struct {
	BoundElements json.RawMessage `json:"boundElements"`
	Points        json.RawMessage `json:"points"`
	Seed          json.RawMessage `json:"seed"`
	Label         json.RawMessage `json:"label"`
	Start         json.RawMessage `json:"start"`
	End           json.RawMessage `json:"end"`
}

// ExcalidrawElementFormat classifies a single raw JSON element as "native"
// (produced by Excalidraw's own convertToExcalidrawElements: has
// boundElements/points/seed, no label/start/end), "skeleton" (what
// cheatExcalidraw teaches the LLM to emit: has label/start/end, no
// boundElements/points/seed), or "unknown" for anything that matches both or
// neither set of markers (e.g. a bare text element, which has neither) —
// callers should treat "unknown" permissively rather than erroring.
func ExcalidrawElementFormat(raw json.RawMessage) string {
	var probe excalidrawFormatProbe
	if err := json.Unmarshal(raw, &probe); err != nil {
		return "unknown"
	}
	native := probe.BoundElements != nil || probe.Points != nil || probe.Seed != nil
	skeleton := probe.Label != nil || probe.Start != nil || probe.End != nil
	switch {
	case native && !skeleton:
		return "native"
	case skeleton && !native:
		return "skeleton"
	default:
		return "unknown"
	}
}

// ---------------------------------------------------------------------------
// Raw scene parsing: keeps every element's bytes untouched unless a patch
// specifically targets it.
// ---------------------------------------------------------------------------

func parseExcalidrawSceneRaw(source string) (map[string]json.RawMessage, []json.RawMessage, error) {
	source = strings.TrimSpace(source)
	if source == "" {
		return nil, nil, fmt.Errorf("excalidraw source is empty")
	}
	var top map[string]json.RawMessage
	if err := json.Unmarshal([]byte(source), &top); err != nil {
		return nil, nil, fmt.Errorf("parse excalidraw JSON: %w", err)
	}
	rawElements, ok := top["elements"]
	if !ok || len(bytes.TrimSpace(rawElements)) == 0 {
		rawElements = json.RawMessage("[]")
	}
	var elements []json.RawMessage
	if err := json.Unmarshal(rawElements, &elements); err != nil {
		return nil, nil, fmt.Errorf("parse excalidraw elements array: %w", err)
	}
	delete(top, "elements")
	return top, elements, nil
}

func serializeExcalidrawScene(top map[string]json.RawMessage, elements []json.RawMessage) (string, error) {
	if elements == nil {
		elements = []json.RawMessage{}
	}
	elementsJSON, err := json.Marshal(elements)
	if err != nil {
		return "", fmt.Errorf("marshal excalidraw elements: %w", err)
	}
	out := make(map[string]json.RawMessage, len(top)+1)
	for k, v := range top {
		out[k] = v
	}
	out["elements"] = elementsJSON
	b, err := json.Marshal(out)
	if err != nil {
		return "", fmt.Errorf("marshal excalidraw scene: %w", err)
	}
	return string(b), nil
}

type excalidrawElementMeta struct {
	ID   string `json:"id"`
	Type string `json:"type"`
}

func decodeExcalidrawElementMeta(raw json.RawMessage) (excalidrawElementMeta, error) {
	var meta excalidrawElementMeta
	if err := json.Unmarshal(raw, &meta); err != nil {
		return excalidrawElementMeta{}, err
	}
	return meta, nil
}

func findExcalidrawElementIndex(elements []json.RawMessage, id string) (int, error) {
	for i, raw := range elements {
		meta, err := decodeExcalidrawElementMeta(raw)
		if err != nil {
			continue
		}
		if meta.ID == id {
			return i, nil
		}
	}
	return -1, fmt.Errorf("element_patches references unknown id %q", id)
}

// decodeExcalidrawElementMap fully decodes ONE element for mutation.
// UseNumber() is essential: it preserves the original textual form of every
// number on this element (including nested arrays like `points`) so fields
// the patch does not touch survive the decode/mutate/encode round-trip
// without float64 reformatting.
func decodeExcalidrawElementMap(raw json.RawMessage) (map[string]any, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var m map[string]any
	if err := dec.Decode(&m); err != nil {
		return nil, err
	}
	return m, nil
}

func encodeExcalidrawElementMap(m map[string]any) (json.RawMessage, error) {
	b, err := json.Marshal(m)
	if err != nil {
		return nil, err
	}
	return json.RawMessage(b), nil
}

// numberField reads a numeric field regardless of whether it came from a
// UseNumber() decode (json.Number) or a plain json.Unmarshal (float64).
func numberField(m map[string]any, key string) (float64, bool) {
	switch v := m[key].(type) {
	case json.Number:
		f, err := v.Float64()
		if err != nil {
			return 0, false
		}
		return f, true
	case float64:
		return v, true
	default:
		return 0, false
	}
}

// findNativeBoundTextID returns the id of the child text element bound to m
// via m["boundElements"] (native format only). Skeleton format has no
// boundElements; callers check label.text for that case instead.
func findNativeBoundTextID(m map[string]any) (string, bool) {
	bound, ok := m["boundElements"].([]any)
	if !ok {
		return "", false
	}
	for _, item := range bound {
		entry, ok := item.(map[string]any)
		if !ok {
			continue
		}
		if t, _ := entry["type"].(string); t == "text" {
			if id, ok := entry["id"].(string); ok && id != "" {
				return id, true
			}
		}
	}
	return "", false
}

// ---------------------------------------------------------------------------
// element_patches: style / text / move / add / delete.
// ---------------------------------------------------------------------------

type excalidrawElementPatch struct {
	Op       string         `json:"op"`
	ID       string         `json:"id"`
	Changes  map[string]any `json:"changes,omitempty"`
	Text     *string        `json:"text,omitempty"`
	X        *float64       `json:"x,omitempty"`
	Y        *float64       `json:"y,omitempty"`
	Skeleton map[string]any `json:"skeleton,omitempty"`
}

// applyExcalidrawElementPatches parses rawPatches (a JSON array string) and
// applies each patch in order against the current persisted scene (source),
// which may be skeleton or native format (or a mix, mid-race). On any error
// the whole patch set is rejected and source is returned unchanged — no
// partial application, mirroring applyDrawioCellPatches / ValidateDrawioXML's
// reject-on-invalid principle.
func applyExcalidrawElementPatches(source, rawPatches string) (string, error) {
	rawPatches = strings.TrimSpace(rawPatches)
	if rawPatches == "" {
		return source, nil
	}
	var patches []excalidrawElementPatch
	if err := json.Unmarshal([]byte(rawPatches), &patches); err != nil {
		return "", fmt.Errorf("parse element_patches: %w", err)
	}
	if len(patches) == 0 {
		return source, nil
	}

	top, elements, err := parseExcalidrawSceneRaw(source)
	if err != nil {
		return "", fmt.Errorf("parse current excalidraw source: %w", err)
	}

	for i, patch := range patches {
		op := strings.ToLower(strings.TrimSpace(patch.Op))
		id := strings.TrimSpace(patch.ID)
		switch op {
		case "style":
			if id == "" {
				return "", fmt.Errorf("element_patches[%d].id is required for op=style", i)
			}
			if len(patch.Changes) == 0 {
				return "", fmt.Errorf("element_patches[%d].changes is required for op=style", i)
			}
			elements, err = applyExcalidrawStylePatch(elements, id, patch.Changes)
		case "text":
			if id == "" {
				return "", fmt.Errorf("element_patches[%d].id is required for op=text", i)
			}
			if patch.Text == nil {
				return "", fmt.Errorf("element_patches[%d].text is required for op=text", i)
			}
			elements, err = applyExcalidrawTextPatch(elements, id, *patch.Text)
		case "move":
			if id == "" {
				return "", fmt.Errorf("element_patches[%d].id is required for op=move", i)
			}
			if patch.X == nil || patch.Y == nil {
				return "", fmt.Errorf("element_patches[%d].x and .y are required for op=move", i)
			}
			elements, err = applyExcalidrawMovePatch(elements, id, *patch.X, *patch.Y)
		case "add":
			elements, err = applyExcalidrawAddPatch(elements, patch.Skeleton)
		case "delete":
			if id == "" {
				return "", fmt.Errorf("element_patches[%d].id is required for op=delete", i)
			}
			elements, err = applyExcalidrawDeletePatch(elements, id)
		default:
			err = fmt.Errorf("element_patches[%d].op %q is not supported (expected style|text|move|add|delete)", i, patch.Op)
		}
		if err != nil {
			return "", err
		}
	}

	out, err := serializeExcalidrawScene(top, elements)
	if err != nil {
		return "", err
	}
	if err := ValidateExcalidrawScene(out); err != nil {
		return "", fmt.Errorf("patched excalidraw JSON is invalid: %w", err)
	}
	return out, nil
}

// applyExcalidrawStylePatch merges changes' keys directly onto the element's
// top level. Both formats keep visual attributes (backgroundColor,
// strokeColor, strokeWidth, ...) as top-level fields, so this is
// format-agnostic — no need to know skeleton vs native.
func applyExcalidrawStylePatch(elements []json.RawMessage, id string, changes map[string]any) ([]json.RawMessage, error) {
	idx, err := findExcalidrawElementIndex(elements, id)
	if err != nil {
		return nil, err
	}
	m, err := decodeExcalidrawElementMap(elements[idx])
	if err != nil {
		return nil, fmt.Errorf("decode element %q: %w", id, err)
	}
	for k, v := range changes {
		m[k] = v
	}
	raw, err := encodeExcalidrawElementMap(m)
	if err != nil {
		return nil, fmt.Errorf("encode element %q: %w", id, err)
	}
	elements[idx] = raw
	return elements, nil
}

// applyExcalidrawTextPatch changes an element's displayed text. Skeleton
// containers/arrows keep their label inline (label.text); a bare skeleton/
// native text element keeps it directly (text); a native container/arrow
// keeps it on a SEPARATE bound text element referenced via boundElements —
// so for that case we must locate and edit the bound element, not the
// container itself (see task spec step 2).
func applyExcalidrawTextPatch(elements []json.RawMessage, id, text string) ([]json.RawMessage, error) {
	idx, err := findExcalidrawElementIndex(elements, id)
	if err != nil {
		return nil, err
	}
	m, err := decodeExcalidrawElementMap(elements[idx])
	if err != nil {
		return nil, fmt.Errorf("decode element %q: %w", id, err)
	}

	if _, hasLabel := m["label"]; hasLabel {
		label, ok := m["label"].(map[string]any)
		if !ok || label == nil {
			label = map[string]any{}
		}
		label["text"] = text
		m["label"] = label
		raw, err := encodeExcalidrawElementMap(m)
		if err != nil {
			return nil, err
		}
		elements[idx] = raw
		return elements, nil
	}

	if typ, _ := m["type"].(string); typ == "text" {
		m["text"] = text
		raw, err := encodeExcalidrawElementMap(m)
		if err != nil {
			return nil, err
		}
		elements[idx] = raw
		return elements, nil
	}

	boundTextID, ok := findNativeBoundTextID(m)
	if !ok {
		return nil, fmt.Errorf("element_patches text op: element %q has neither a skeleton label nor a native bound text child", id)
	}
	textIdx, err := findExcalidrawElementIndex(elements, boundTextID)
	if err != nil {
		return nil, fmt.Errorf("element_patches text op: bound text %q of container %q not found in elements", boundTextID, id)
	}
	textMap, err := decodeExcalidrawElementMap(elements[textIdx])
	if err != nil {
		return nil, fmt.Errorf("decode bound text element %q: %w", boundTextID, err)
	}
	textMap["text"] = text
	if _, hasOriginal := textMap["originalText"]; hasOriginal {
		textMap["originalText"] = text
	}
	raw, err := encodeExcalidrawElementMap(textMap)
	if err != nil {
		return nil, err
	}
	elements[textIdx] = raw
	return elements, nil
}

// applyExcalidrawMovePatch sets an element's x/y. As a best-effort courtesy
// (not a correctness requirement from the task spec) it also shifts a native
// bound text child by the same delta so the label doesn't visually detach
// from its container. Arrows bound to this shape (startBinding/endBinding)
// are intentionally left untouched: their geometry is derived by the
// renderer, not by us, and re-deriving it is out of scope here.
func applyExcalidrawMovePatch(elements []json.RawMessage, id string, x, y float64) ([]json.RawMessage, error) {
	idx, err := findExcalidrawElementIndex(elements, id)
	if err != nil {
		return nil, err
	}
	m, err := decodeExcalidrawElementMap(elements[idx])
	if err != nil {
		return nil, fmt.Errorf("decode element %q: %w", id, err)
	}
	oldX, oldXOK := numberField(m, "x")
	oldY, oldYOK := numberField(m, "y")
	m["x"] = x
	m["y"] = y
	raw, err := encodeExcalidrawElementMap(m)
	if err != nil {
		return nil, err
	}
	elements[idx] = raw

	if boundTextID, ok := findNativeBoundTextID(m); ok && oldXOK && oldYOK {
		dx := x - oldX
		dy := y - oldY
		if textIdx, err := findExcalidrawElementIndex(elements, boundTextID); err == nil {
			if textMap, err := decodeExcalidrawElementMap(elements[textIdx]); err == nil {
				if tx, ok := numberField(textMap, "x"); ok {
					textMap["x"] = tx + dx
				}
				if ty, ok := numberField(textMap, "y"); ok {
					textMap["y"] = ty + dy
				}
				if raw2, err := encodeExcalidrawElementMap(textMap); err == nil {
					elements[textIdx] = raw2
				}
			}
		}
	}
	return elements, nil
}

// applyExcalidrawAddPatch appends a brand-new skeleton element as-is. There
// is no "precision to preserve" concern for genuinely new content, so unlike
// style/text/move this does not need to touch any existing element. Whether
// this skeleton element gets converted to full native fields (points/seed/
// boundElements/...) happens at RENDER time in the frontend, which already
// walks `elements` and converts any element missing native-only fields (see
// ExcalidrawElementFormat / task spec step 2's "add" note) — the Go backend
// has no equivalent of the official convertToExcalidrawElements JS function,
// so it deliberately does not attempt the conversion itself.
func applyExcalidrawAddPatch(elements []json.RawMessage, skeleton map[string]any) ([]json.RawMessage, error) {
	if skeleton == nil {
		return nil, fmt.Errorf("element_patches add op requires a skeleton object")
	}
	id, _ := skeleton["id"].(string)
	id = strings.TrimSpace(id)
	if id == "" {
		return nil, fmt.Errorf("element_patches add op: skeleton.id is required")
	}
	if _, err := findExcalidrawElementIndex(elements, id); err == nil {
		return nil, fmt.Errorf("element_patches add op: id %q already exists", id)
	}
	raw, err := json.Marshal(skeleton)
	if err != nil {
		return nil, fmt.Errorf("marshal add skeleton: %w", err)
	}
	return append(elements, json.RawMessage(raw)), nil
}

// applyExcalidrawDeletePatch removes the element with the given id. If any
// other element's boundElements references it (the usual case: id was a
// bound text child of a container/arrow), that reference is cleaned up too.
// Arrows whose startBinding/endBinding.elementId points at a deleted SHAPE
// are intentionally left dangling — per task spec, that's a user-caused
// dangling state we are not responsible for repairing, and refusing to
// delete because of it would be an over-eager failure mode.
func applyExcalidrawDeletePatch(elements []json.RawMessage, id string) ([]json.RawMessage, error) {
	idx, err := findExcalidrawElementIndex(elements, id)
	if err != nil {
		return nil, err
	}
	elements = append(append([]json.RawMessage{}, elements[:idx]...), elements[idx+1:]...)

	for i, raw := range elements {
		m, err := decodeExcalidrawElementMap(raw)
		if err != nil {
			continue
		}
		bound, ok := m["boundElements"].([]any)
		if !ok {
			continue
		}
		filtered := make([]any, 0, len(bound))
		changed := false
		for _, item := range bound {
			if entry, ok := item.(map[string]any); ok {
				if bid, _ := entry["id"].(string); bid == id {
					changed = true
					continue
				}
			}
			filtered = append(filtered, item)
		}
		if !changed {
			continue
		}
		m["boundElements"] = filtered
		raw2, err := encodeExcalidrawElementMap(m)
		if err != nil {
			continue
		}
		elements[i] = raw2
	}
	return elements, nil
}

// ValidateExcalidrawScene is the "basic legality" check run once after all
// patches are applied (task spec step 2's final bullet): elements must be an
// array, and each element must carry non-empty id/type with no duplicate ids.
// This intentionally does not validate bindings/geometry — that's the same
// "cheap defense in depth" posture as ValidateDrawioXML's warnings, not a
// full schema validator.
func ValidateExcalidrawScene(source string) error {
	top, elements, err := parseExcalidrawSceneRaw(source)
	if err != nil {
		return err
	}
	if typeRaw, ok := top["type"]; ok {
		var t string
		if err := json.Unmarshal(typeRaw, &t); err == nil && t != "" && t != "excalidraw" {
			return fmt.Errorf(`excalidraw JSON top-level "type" must be "excalidraw", got %q`, t)
		}
	}
	seen := make(map[string]bool, len(elements))
	for i, raw := range elements {
		meta, err := decodeExcalidrawElementMeta(raw)
		if err != nil {
			return fmt.Errorf("elements[%d] is not a valid JSON object: %w", i, err)
		}
		if strings.TrimSpace(meta.ID) == "" {
			return fmt.Errorf("elements[%d] missing id", i)
		}
		if strings.TrimSpace(meta.Type) == "" {
			return fmt.Errorf("elements[%d] (id=%s) missing type", i, meta.ID)
		}
		if seen[meta.ID] {
			return fmt.Errorf("duplicate element id %q", meta.ID)
		}
		seen[meta.ID] = true
	}
	return nil
}

// ---------------------------------------------------------------------------
// Decision-summary path: when there's no element_patches (task spec step 3).
// ---------------------------------------------------------------------------

// excalidrawSummaryItem is the "only what an LLM needs to decide" projection
// of one element — deliberately excludes seed/points/versionNonce/
// boundElements and any other render-only field.
type excalidrawSummaryItem struct {
	ID              string
	Type            string
	X               float64
	Y               float64
	Width           float64
	Height          float64
	Text            string
	BackgroundColor string
}

// ExtractExcalidrawDecisionSummary reduces a persisted scene (skeleton OR
// native — both accepted) down to the handful of semantic fields an LLM
// needs to decide "what to change": id, type, rough position/size, text
// content, background color. It never surfaces seed/points/versionNonce/
// boundElements, so a modify-intent prompt never has to re-read (and risk
// re-emitting, corrupting) a large precision-bearing native scene.
func ExtractExcalidrawDecisionSummary(source string) ([]excalidrawSummaryItem, error) {
	_, elements, err := parseExcalidrawSceneRaw(source)
	if err != nil {
		return nil, err
	}

	// Pre-pass: index standalone `type=="text"` elements' text by id, so the
	// main pass can resolve a native container's bound text without a nested
	// search per element.
	textByID := make(map[string]string, len(elements))
	for _, raw := range elements {
		m, err := decodeExcalidrawElementMap(raw)
		if err != nil {
			continue
		}
		if t, _ := m["type"].(string); t == "text" {
			if id, _ := m["id"].(string); id != "" {
				if text, ok := m["text"].(string); ok {
					textByID[id] = text
				}
			}
		}
	}

	items := make([]excalidrawSummaryItem, 0, len(elements))
	for _, raw := range elements {
		m, err := decodeExcalidrawElementMap(raw)
		if err != nil {
			continue
		}
		item := excalidrawSummaryItem{}
		item.ID, _ = m["id"].(string)
		item.Type, _ = m["type"].(string)
		item.X, _ = numberField(m, "x")
		item.Y, _ = numberField(m, "y")
		item.Width, _ = numberField(m, "width")
		item.Height, _ = numberField(m, "height")
		item.BackgroundColor, _ = m["backgroundColor"].(string)

		if item.Type == "text" {
			item.Text, _ = m["text"].(string)
		} else if label, ok := m["label"].(map[string]any); ok {
			item.Text, _ = label["text"].(string)
		} else if boundTextID, ok := findNativeBoundTextID(m); ok {
			item.Text = textByID[boundTextID]
		}
		items = append(items, item)
	}
	return items, nil
}

// formatExcalidrawDecisionSummary renders the summary as a compact text block
// for the LLM prompt — not JSON, to discourage the model from treating it as
// something to echo back verbatim.
func formatExcalidrawDecisionSummary(items []excalidrawSummaryItem) string {
	if len(items) == 0 {
		return "(空场景，当前没有任何元素)"
	}
	var b strings.Builder
	for _, item := range items {
		fmt.Fprintf(&b, "- id=%s type=%s x=%.0f y=%.0f", item.ID, item.Type, item.X, item.Y)
		if item.Width > 0 {
			fmt.Fprintf(&b, " w=%.0f", item.Width)
		}
		if item.Height > 0 {
			fmt.Fprintf(&b, " h=%.0f", item.Height)
		}
		if item.Text != "" {
			fmt.Fprintf(&b, " text=%q", item.Text)
		}
		if item.BackgroundColor != "" {
			fmt.Fprintf(&b, " backgroundColor=%s", item.BackgroundColor)
		}
		b.WriteString("\n")
	}
	return strings.TrimRight(b.String(), "\n")
}

// editExcalidrawSkeletonDirect is the "no element_patches" LLM decision path.
// Unlike drawio's editDrawioXMLDirect (which hands the LLM the FULL current
// XML to edit in place), this hands the LLM only the decision summary and
// asks for a full skeleton rewrite — see task spec step 3 for why: making the
// LLM re-read/re-emit a large native JSON scene (seed/points/boundElements
// etc) risks it corrupting exactly the precision-bearing fields this whole
// feature exists to protect, and mirrors the drawio current_source
// "让 LLM 抄一份大文档" failure mode this project already had to fix once.
func editExcalidrawSkeletonDirect(ctx context.Context, llm agent.CompletionProvider, model, currentSource, instruction string) (string, error) {
	summary := "(当前没有可解析的既有场景，视为空白画布)"
	if items, err := ExtractExcalidrawDecisionSummary(currentSource); err == nil {
		summary = formatExcalidrawDecisionSummary(items)
	}

	sys := PromptCommon +
		"\n本次任务是「Excalidraw 增量修改」：下面给你的不是完整源码，而是当前场景的『决策摘要』" +
		"（每个元素的 id/type/大致坐标/文字/背景色），故意省略了 seed/points/boundElements 等渲染专用字段，" +
		"避免你逐字抄写无关内容。" +
		"\n请输出骨架格式的【完整新场景】JSON：{\"type\":\"excalidraw\",\"elements\":[...]}。" +
		"未提及要改动的元素，尽量沿用摘要里的 id 和大致坐标；只对指令涉及的部分做增删改。" +
		"\n返回完整的新场景 JSON，不要 diff 格式。" +
		EngineCheatsheet("excalidraw")
	user := fmt.Sprintf(
		"当前场景决策摘要（不是完整源码）：\n%s\n\n修改指令：\n%s\n\n请输出修改后的完整 excalidraw 骨架 JSON，不要 markdown 围栏。",
		summary, instruction,
	)

	res, err := llm.Complete(ctx, agent.CompletionRequest{
		Model:        model,
		SystemPrompt: sys,
		UserPrompt:   user,
		MaxTokens:    generationMaxOutputTokens,
		Temperature:  generationTemperature,
	})
	if err != nil {
		return "", err
	}
	return stripCodeFence(res.Content), nil
}
