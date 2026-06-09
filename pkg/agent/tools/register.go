package tools

import (
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore"
)

// RegisterGraphTools registers all Neo4j-backed graph analysis tools.
func RegisterGraphTools(r *agent.ToolRegistry, client *neo4jclient.Client, fileProvider FileContentProvider) {
	// File tools (requires FileTreeProvider for list/search capabilities)
	if treeProvider, ok := fileProvider.(FileTreeProvider); ok {
		r.MustRegister(&ListFilesTool{Provider: treeProvider})
		r.MustRegister(&SearchInFilesTool{Provider: treeProvider})
		r.MustRegister(&GetFileMetadataTool{Provider: fileProvider})
		r.MustRegister(&DiffFilesTool{Provider: fileProvider})
	}

	// Advanced graph tools — routed through the pkg/graph/query seams (S-2),
	// so their Cypher lives in neo4jstore and they are fake-testable.
	r.MustRegister(&GraphStatisticsTool{Insights: neo4jstore.NewInsightAdapter(client)})
	r.MustRegister(&FindAllPathsTool{Traversal: neo4jstore.NewTraversalAdapter(client)})

	r.MustRegister(&ListPackagesTool{Client: client})
	r.MustRegister(&ListPackageContentsTool{Client: client})
	r.MustRegister(&GetEntityDetailTool{Client: client})
	r.MustRegister(&GetFileDeclarationsTool{Client: client})
	r.MustRegister(&GetTransitiveDepsTool{Client: client})
	r.MustRegister(&DetectCircularDepsTool{Client: client})
	r.MustRegister(&GetCallersTool{Client: client})
	r.MustRegister(&GetCalleesTool{Client: client})
	r.MustRegister(&GetCallPathTool{Client: client})
	r.MustRegister(&GetCallHotspotsTool{Client: client})
	r.MustRegister(&AnalyzeImpactTool{Client: client})
	r.MustRegister(&GetImplementationsTool{Client: client})
	r.MustRegister(&GetInterfacesOfTool{Client: client})
	r.MustRegister(&GetFieldAccessTool{Client: client})
	r.MustRegister(&DetectWriteConflictsTool{Client: client})
	r.MustRegister(&GetComplexityReportTool{Client: client})
	r.MustRegister(&DetectDeadCodeTool{Client: client})
	r.MustRegister(&GetCouplingReportTool{Client: client})
	r.MustRegister(&GetGoroutineLaunchesTool{Client: client})
	r.MustRegister(&SearchEntitiesTool{Client: client})
	r.MustRegister(&GetSourceCodeTool{FileProvider: fileProvider})
	r.MustRegister(&ExecuteCypherTool{Raw: neo4jstore.NewRawAdapter(client)})
}

// RegisterGenerationTools registers all generation pipeline tools.
func RegisterGenerationTools(r *agent.ToolRegistry, deps *GenerationDeps) {
	r.MustRegister(&LoadGraphInsightsTool{Deps: deps})
	r.MustRegister(&RetrieveEvidenceTool{Deps: deps})
	r.MustRegister(&GenerateWithTemplateTool{Deps: deps})
	r.MustRegister(&PersistArtifactTool{Deps: deps})
}

// RegisterAll registers all available tools (graph + generation).
// If generationDeps is nil, only graph tools are registered.
func RegisterAll(r *agent.ToolRegistry, client *neo4jclient.Client, fileProvider FileContentProvider, generationDeps *GenerationDeps) {
	RegisterGraphTools(r, client, fileProvider)
	if generationDeps != nil {
		RegisterGenerationTools(r, generationDeps)
	}
}
