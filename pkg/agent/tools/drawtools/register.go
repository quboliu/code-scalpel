package drawtools

import (
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

// Deps is what the caller must wire in to register the DrawAgent's
// domain-specific tools. The LLM-using tools (explain / generate / modify)
// receive their provider per-call via agent.LLMAwareTool, not here.
type Deps struct {
	DiagramService *diagramset.Service
	RuntimeConfig  *runtimeconfig.Store
}

// RegisterDrawTools installs the DrawAgent's domain tools on the shared
// ToolRegistry. Tools the DrawAgent also depends on (search_entities,
// get_callers, etc.) are registered by RegisterGraphTools elsewhere; the
// SKILL.md's allowed_tools whitelist enforces visibility.
//
// Idempotent in the sense that a second call will error on duplicate names —
// callers should invoke it once during router setup.
func RegisterDrawTools(r *agent.ToolRegistry, deps Deps) {
	if r == nil {
		return
	}
	var templateSearch DiagramTemplateSearchService
	if deps.DiagramService != nil {
		templateSearch = deps.DiagramService
	}
	r.MustRegister(&RetrieveTemplateTool{Service: templateSearch})
	r.MustRegister(&BorrowStyleTool{Service: deps.DiagramService})
	r.MustRegister(&ExplainDiagramTool{})
	r.MustRegister(&GenerateSourceTool{runtimeConfig: deps.RuntimeConfig})
	r.MustRegister(&ModifySourceTool{DiagramService: deps.DiagramService, runtimeConfig: deps.RuntimeConfig})
	r.MustRegister(&SaveDiagramTool{Service: deps.DiagramService})
}
