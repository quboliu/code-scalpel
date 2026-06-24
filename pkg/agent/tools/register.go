package tools

import (
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// GraphReadModel is the graph read-model Interface required by agent graph tools.
// The concrete production adapter lives in pkg/graph/readmodel; tests can pass
// fake readers without importing Neo4j.
type GraphReadModel interface {
	InsightReader() query.InsightReader
	TraversalReader() query.TraversalReader
	RawReader() query.RawReader
	NavigationReader() query.NavigationReader
	DependencyReader() query.DependencyReader
	CallGraphReader() query.CallGraphReader
	EntityRelationReader() query.EntityRelationReader
	QualityReader() query.QualityReader
}

// RegisterGraphTools registers all Neo4j-backed graph analysis tools.
func RegisterGraphTools(r *agent.ToolRegistry, client *neo4jclient.Client, readModel GraphReadModel, fileProvider FileContentProvider) {
	// File tools (requires FileTreeProvider for list/search capabilities)
	if treeProvider, ok := fileProvider.(FileTreeProvider); ok {
		r.MustRegister(&ListFilesTool{Provider: treeProvider})
		r.MustRegister(&SearchInFilesTool{Provider: treeProvider})
		r.MustRegister(&GetFileMetadataTool{Provider: fileProvider})
		r.MustRegister(&DiffFilesTool{Provider: fileProvider})
	}

	var insights query.InsightReader
	var traversal query.TraversalReader
	var raw query.RawReader
	var navigation query.NavigationReader
	var dependency query.DependencyReader
	var callGraph query.CallGraphReader
	var relations query.EntityRelationReader
	var quality query.QualityReader
	if readModel != nil {
		insights = readModel.InsightReader()
		traversal = readModel.TraversalReader()
		raw = readModel.RawReader()
		navigation = readModel.NavigationReader()
		dependency = readModel.DependencyReader()
		callGraph = readModel.CallGraphReader()
		relations = readModel.EntityRelationReader()
		quality = readModel.QualityReader()
	}

	// Advanced graph tools — routed through the pkg/graph/query seams, with
	// production Adapter wiring owned by pkg/graph/readmodel.
	r.MustRegister(&GraphStatisticsTool{Insights: insights})
	r.MustRegister(&FindAllPathsTool{Traversal: traversal})

	r.MustRegister(&ListPackagesTool{Navigation: navigation})
	r.MustRegister(&ListPackageContentsTool{Navigation: navigation})
	r.MustRegister(&GetEntityDetailTool{Navigation: navigation})
	r.MustRegister(&GetFileDeclarationsTool{Navigation: navigation})
	r.MustRegister(&GetTransitiveDepsTool{Dependency: dependency})
	r.MustRegister(&DetectCircularDepsTool{Dependency: dependency})
	r.MustRegister(&GetCallersTool{CallGraph: callGraph})
	r.MustRegister(&GetCalleesTool{CallGraph: callGraph})
	r.MustRegister(&GetCallPathTool{CallGraph: callGraph})
	r.MustRegister(&GetCallHotspotsTool{CallGraph: callGraph})
	r.MustRegister(&AnalyzeImpactTool{Relations: relations})
	r.MustRegister(&GetImplementationsTool{Relations: relations})
	r.MustRegister(&GetInterfacesOfTool{Relations: relations})
	r.MustRegister(&GetFieldAccessTool{Relations: relations})
	r.MustRegister(&DetectWriteConflictsTool{Quality: quality})
	r.MustRegister(&GetComplexityReportTool{Quality: quality})
	r.MustRegister(&DetectDeadCodeTool{Quality: quality})
	r.MustRegister(&GetCouplingReportTool{Dependency: dependency})
	r.MustRegister(&GetGoroutineLaunchesTool{Quality: quality})
	r.MustRegister(&SearchEntitiesTool{Client: client})
	r.MustRegister(&GetSourceCodeTool{FileProvider: fileProvider})
	r.MustRegister(&ExecuteCypherTool{Raw: raw})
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
func RegisterAll(r *agent.ToolRegistry, client *neo4jclient.Client, readModel GraphReadModel, fileProvider FileContentProvider, generationDeps *GenerationDeps) {
	RegisterGraphTools(r, client, readModel, fileProvider)
	if generationDeps != nil {
		RegisterGenerationTools(r, generationDeps)
	}
}
