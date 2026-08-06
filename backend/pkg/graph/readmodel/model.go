// Package readmodel owns production wiring for graph read-only Interfaces.
//
// The typed query seams live in pkg/graph/query; concrete Neo4j adapters live in
// pkg/graph/query/neo4jstore. This Module gives composition roots one canonical
// place to turn a storage client into graph read-model Interfaces, instead of
// scattering adapter constructors across RAG, API runtime, MCP, and workers.
package readmodel

import (
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore"
)

// Model is the graph read-model facade. Its Interface intentionally exposes
// role-shaped query seams, not Neo4j client methods.
type Model struct {
	readers Readers
}

// Readers groups the role-shaped query Interfaces behind the read-model facade.
// Callers should usually ask the Model for the reader they need instead of
// depending on this struct directly.
type Readers struct {
	Search       query.SearchReader
	Insights     query.InsightReader
	Traversal    query.TraversalReader
	Raw          query.RawReader
	CFG          query.CFGReader
	Code         query.CodeDisplayReader
	MapGeo       query.MapGeoReader
	Knowledge    query.KnowledgeReader
	Catalog      query.CatalogReader
	FileGraph    query.FileGraphReader
	Browse       query.GraphBrowseReader
	Schema       query.GraphSchemaReader
	Snapshot     query.SnapshotReader
	Parent       query.ParentEntityReader
	Navigation   query.NavigationReader
	Dependency   query.DependencyReader
	CallGraph    query.CallGraphReader
	Relations    query.EntityRelationReader
	Quality      query.QualityReader
	EntitySearch query.EntitySearchReader
	Flow         query.FlowReader
	TypeSurface  query.TypeSurfaceReader
}

// New creates a read-model facade from already-built query Interfaces. Tests and
// alternate composition roots can pass fakes here without importing neo4jstore.
func New(search query.SearchReader) *Model {
	return NewWithReaders(Readers{Search: search})
}

// NewWithReaders creates a read-model facade from already-built query Interfaces.
func NewWithReaders(readers Readers) *Model {
	return &Model{readers: readers}
}

// NewNeo4j creates the production read model backed by Neo4j adapters.
func NewNeo4j(client *neo4jclient.Client) *Model {
	if client == nil {
		return New(nil)
	}
	return NewWithReaders(Readers{
		Search:       neo4jstore.NewSearchAdapter(client),
		Insights:     neo4jstore.NewInsightAdapter(client),
		Traversal:    neo4jstore.NewTraversalAdapter(client),
		Raw:          neo4jstore.NewRawAdapter(client),
		CFG:          neo4jstore.NewCFGAdapter(client),
		Code:         neo4jstore.NewCodeDisplayAdapter(client),
		MapGeo:       neo4jstore.NewMapGeoAdapter(client),
		Knowledge:    neo4jstore.NewKnowledgeAdapter(client),
		Catalog:      neo4jstore.NewCatalogAdapter(client),
		FileGraph:    neo4jstore.NewFileGraphAdapter(client),
		Browse:       neo4jstore.NewGraphBrowseAdapter(client),
		Schema:       neo4jstore.NewGraphSchemaAdapter(client),
		Snapshot:     neo4jstore.NewSnapshotAdapter(client),
		Parent:       neo4jstore.NewParentEntityAdapter(client),
		Navigation:   neo4jstore.NewNavigationAdapter(client),
		Dependency:   neo4jstore.NewDependencyAdapter(client),
		CallGraph:    neo4jstore.NewCallGraphAdapter(client),
		Relations:    neo4jstore.NewEntityRelationAdapter(client),
		Quality:      neo4jstore.NewQualityAdapter(client),
		EntitySearch: neo4jstore.NewEntitySearchAdapter(client),
		Flow:         neo4jstore.NewFlowAdapter(client),
		TypeSurface:  neo4jstore.NewTypeSurfaceAdapter(client),
	})
}

// SearchReader returns the retrieval read-model Interface used by QA/RAG.
func (m *Model) SearchReader() query.SearchReader {
	if m == nil {
		return nil
	}
	return m.readers.Search
}

// InsightReader returns the aggregate graph-insight Interface used by graph tools.
func (m *Model) InsightReader() query.InsightReader {
	if m == nil {
		return nil
	}
	return m.readers.Insights
}

// TraversalReader returns the subgraph traversal Interface used by graph tools.
func (m *Model) TraversalReader() query.TraversalReader {
	if m == nil {
		return nil
	}
	return m.readers.Traversal
}

// RawReader returns the contained raw-Cypher escape-hatch Interface.
func (m *Model) RawReader() query.RawReader {
	if m == nil {
		return nil
	}
	return m.readers.Raw
}

// CFGReader returns the control-flow graph Interface used by Graph HTTP views.
func (m *Model) CFGReader() query.CFGReader {
	if m == nil {
		return nil
	}
	return m.readers.CFG
}

// CodeDisplayReader returns the Cards native CodeGraph projection Interface.
func (m *Model) CodeDisplayReader() query.CodeDisplayReader {
	if m == nil {
		return nil
	}
	return m.readers.Code
}

// MapGeoReader returns the MapLibre GeoJSON facts Interface.
func (m *Model) MapGeoReader() query.MapGeoReader {
	if m == nil {
		return nil
	}
	return m.readers.MapGeo
}

// KnowledgeReader returns the Cards UA KnowledgeGraph facts Interface.
func (m *Model) KnowledgeReader() query.KnowledgeReader {
	if m == nil {
		return nil
	}
	return m.readers.Knowledge
}

// CatalogReader returns the graph entity catalog Interface.
func (m *Model) CatalogReader() query.CatalogReader {
	if m == nil {
		return nil
	}
	return m.readers.Catalog
}

// FileGraphReader returns the file-scoped graph Interface.
func (m *Model) FileGraphReader() query.FileGraphReader {
	if m == nil {
		return nil
	}
	return m.readers.FileGraph
}

// GraphBrowseReader returns the legacy graph-browse Interface.
func (m *Model) GraphBrowseReader() query.GraphBrowseReader {
	if m == nil {
		return nil
	}
	return m.readers.Browse
}

// GraphSchemaReader returns the text-to-Cypher graph schema Interface.
func (m *Model) GraphSchemaReader() query.GraphSchemaReader {
	if m == nil {
		return nil
	}
	return m.readers.Schema
}

// SnapshotReader returns the analysis snapshot-history Interface.
func (m *Model) SnapshotReader() query.SnapshotReader {
	if m == nil {
		return nil
	}
	return m.readers.Snapshot
}

// ParentEntityReader returns the parent-entity Interface used by RAG context assembly.
func (m *Model) ParentEntityReader() query.ParentEntityReader {
	if m == nil {
		return nil
	}
	return m.readers.Parent
}

// NavigationReader returns the code-navigation graph Interface used by Agent tools.
func (m *Model) NavigationReader() query.NavigationReader {
	if m == nil {
		return nil
	}
	return m.readers.Navigation
}

// DependencyReader returns the package-dependency graph Interface used by Agent tools.
func (m *Model) DependencyReader() query.DependencyReader {
	if m == nil {
		return nil
	}
	return m.readers.Dependency
}

// CallGraphReader returns the CALLS graph Interface used by Agent tools.
func (m *Model) CallGraphReader() query.CallGraphReader {
	if m == nil {
		return nil
	}
	return m.readers.CallGraph
}

// EntityRelationReader returns the entity relationship graph Interface used by Agent tools.
func (m *Model) EntityRelationReader() query.EntityRelationReader {
	if m == nil {
		return nil
	}
	return m.readers.Relations
}

// QualityReader returns the code-quality graph Interface used by Agent tools.
func (m *Model) QualityReader() query.QualityReader {
	if m == nil {
		return nil
	}
	return m.readers.Quality
}

// EntitySearchReader returns the exact entity lookup Interface used by Agent tools.
func (m *Model) EntitySearchReader() query.EntitySearchReader {
	if m == nil {
		return nil
	}
	return m.readers.EntitySearch
}

// FlowReader 返回结构画像限定使用的关键执行流读取面。
func (m *Model) FlowReader() query.FlowReader {
	if m == nil {
		return nil
	}
	return m.readers.Flow
}

// TypeSurfaceReader 返回结构画像限定使用的类型关系与接口表面读取面。
func (m *Model) TypeSurfaceReader() query.TypeSurfaceReader {
	if m == nil {
		return nil
	}
	return m.readers.TypeSurface
}
