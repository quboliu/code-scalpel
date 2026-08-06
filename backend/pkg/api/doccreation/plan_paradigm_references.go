package doccreation

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

const planParadigmReferencesKey = "paradigm_references"

func (s *Service) resolveParadigmReferences(ctx context.Context, userID uuid.UUID, refs []paradigmreference.Reference) (paradigmreference.Result, error) {
	if len(refs) == 0 {
		return paradigmreference.Result{ResolvedReferences: []paradigmreference.ResolvedReference{}}, nil
	}
	if s.paradigmReferenceResolver == nil {
		return paradigmreference.Result{}, fmt.Errorf("paradigm reference resolver is not configured")
	}
	return s.paradigmReferenceResolver.Resolve(ctx, userID, refs)
}

func paradigmReferencesFromPlanJSON(raw string) ([]paradigmreference.Reference, bool, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, false, nil
	}
	var payload map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return nil, false, err
	}
	encoded, ok := payload[planParadigmReferencesKey]
	if !ok {
		return nil, false, nil
	}
	var refs []paradigmreference.Reference
	if string(encoded) == "null" {
		return []paradigmreference.Reference{}, true, nil
	}
	if err := json.Unmarshal(encoded, &refs); err != nil {
		return nil, false, err
	}
	if refs == nil {
		refs = []paradigmreference.Reference{}
	}
	return refs, true, nil
}

func planJSONReplacingParadigmReferences(raw string, refs []paradigmreference.Reference, present bool) (string, error) {
	var payload map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return "", err
	}
	if payload == nil {
		payload = map[string]json.RawMessage{}
	}
	if present {
		if refs == nil {
			refs = []paradigmreference.Reference{}
		}
		encodedReferences, err := json.Marshal(refs)
		if err != nil {
			return "", err
		}
		payload[planParadigmReferencesKey] = encodedReferences
	} else {
		delete(payload, planParadigmReferencesKey)
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(encoded), nil
}
