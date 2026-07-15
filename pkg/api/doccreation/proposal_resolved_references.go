package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

func resolvedReferencesFromProposalPatch(raw string) []paradigmreference.ResolvedReference {
	references := []paradigmreference.ResolvedReference{}
	var patch struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
	}
	if err := json.Unmarshal([]byte(raw), &patch); err != nil || patch.ResolvedReferences == nil {
		return references
	}
	return patch.ResolvedReferences
}
