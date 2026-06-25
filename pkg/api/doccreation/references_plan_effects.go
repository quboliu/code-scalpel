package doccreation

import (
	"encoding/json"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

func mergePlanEffectsIntoPlanReq(req *CreatePlanRequest, effects composerctx.PlanEffects) {
	if len(effects.SourceProjectIDs) > 0 {
		projectSet := newOrderedStringSet(req.SourceProjectIDs)
		for _, id := range effects.SourceProjectIDs {
			projectSet.add(id)
		}
		req.SourceProjectIDs = projectSet.slice()
	}

	if effects.DocumentTemplateVersionID != "" {
		templateVersionID := effects.DocumentTemplateVersionID
		req.DocumentTemplateVersionID = &templateVersionID
	}

	if len(effects.DiagramSetIDs) > 0 {
		diagramSet := newOrderedStringSet(diagramSetIDsFromPlanJSON(string(plansafeRaw(req.PlanJSON))))
		for _, id := range effects.DiagramSetIDs {
			diagramSet.add(id)
		}
		req.PlanJSON = mergeDiagramSetIDsIntoPlanJSON(req.PlanJSON, diagramSet.slice())
	}
}

// mergeDiagramSetIDsIntoPlanJSON 把 diagram_set_ids 并回 plan_json（保留 plan_json
// 内其它键，如 selection_anchor）。ids 为空时不动 plan_json。
func mergeDiagramSetIDsIntoPlanJSON(raw json.RawMessage, ids []string) json.RawMessage {
	if len(ids) == 0 {
		return raw
	}
	payload := map[string]any{}
	if trimmed := strings.TrimSpace(string(raw)); trimmed != "" && trimmed != "null" {
		_ = json.Unmarshal([]byte(trimmed), &payload)
	}
	payload["diagram_set_ids"] = ids
	merged, err := json.Marshal(payload)
	if err != nil {
		return raw
	}
	return merged
}

type orderedStringSet struct {
	seen  map[string]struct{}
	order []string
}

func newOrderedStringSet(initial []string) *orderedStringSet {
	s := &orderedStringSet{seen: map[string]struct{}{}}
	for _, v := range initial {
		s.add(v)
	}
	return s
}

func (s *orderedStringSet) add(v string) {
	v = strings.TrimSpace(v)
	if v == "" {
		return
	}
	if _, ok := s.seen[v]; ok {
		return
	}
	s.seen[v] = struct{}{}
	s.order = append(s.order, v)
}

func (s *orderedStringSet) slice() []string {
	if len(s.order) == 0 {
		return nil
	}
	return s.order
}

// plansafeRaw 把可能为 nil 的 json.RawMessage 归一为非 nil（空时返回 "{}"）。
func plansafeRaw(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage("{}")
	}
	return raw
}
