package drawchat

import (
	"encoding/base64"
	"encoding/json"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

const (
	resolvedReferenceMarkerPrefix = "\n\n<!-- code-scalpel:resolved-references:v1:"
	resolvedReferenceMarkerSuffix = " -->"
)

// appendResolvedReferenceMarker keeps turn-scoped provenance alongside the
// durable user message without a schema migration. Conversation replay removes
// this private marker before returning message content to clients.
func appendResolvedReferenceMarker(text string, references []paradigmreference.ResolvedReference) string {
	if len(references) == 0 {
		return text
	}
	payload, err := json.Marshal(references)
	if err != nil {
		return text
	}
	return text + resolvedReferenceMarkerPrefix + base64.RawURLEncoding.EncodeToString(payload) + resolvedReferenceMarkerSuffix
}

func stripResolvedReferenceMarker(text string) (string, []paradigmreference.ResolvedReference, bool) {
	idx := strings.LastIndex(text, resolvedReferenceMarkerPrefix)
	if idx < 0 {
		return text, nil, false
	}
	encodedAndSuffix := text[idx+len(resolvedReferenceMarkerPrefix):]
	end := strings.Index(encodedAndSuffix, resolvedReferenceMarkerSuffix)
	if end < 0 || strings.TrimSpace(encodedAndSuffix[end+len(resolvedReferenceMarkerSuffix):]) != "" {
		return text, nil, false
	}
	payload, err := base64.RawURLEncoding.DecodeString(encodedAndSuffix[:end])
	if err != nil {
		return text, nil, false
	}
	references := []paradigmreference.ResolvedReference{}
	if err := json.Unmarshal(payload, &references); err != nil {
		return text, nil, false
	}
	return strings.TrimSuffix(text[:idx], "\n\n"), references, true
}
