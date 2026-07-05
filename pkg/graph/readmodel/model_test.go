package readmodel

import (
	"context"
	"testing"

	neo4jgraph "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

type fakeFlowReader struct{}

func (fakeFlowReader) KeyFlows(context.Context, string, int, int, int) ([]neo4jgraph.KeyFlowData, error) {
	return nil, nil
}

type fakeTypeSurfaceReader struct{}

func (fakeTypeSurfaceReader) TypeRelations(context.Context, string, int, int) (neo4jgraph.TypeRelations, error) {
	return neo4jgraph.TypeRelations{}, nil
}

func (fakeTypeSurfaceReader) InterfaceSurface(context.Context, string, int, int) (neo4jgraph.InterfaceSurface, error) {
	return neo4jgraph.InterfaceSurface{}, nil
}

func TestModelReturnsConfiguredSearchReader(t *testing.T) {
	search := &memstore.SearchFake{}
	model := New(search)

	if got := model.SearchReader(); got != search {
		t.Fatalf("SearchReader() returned %T, want configured reader", got)
	}
}

func TestModelReturnsConfiguredTypedReaders(t *testing.T) {
	search := &memstore.SearchFake{}
	insights := &memstore.InsightFake{}
	traversal := &memstore.TraversalFake{}
	raw := memstore.RawFake{}
	cfg := &memstore.CFGFake{}
	code := &memstore.CodeDisplayFake{}
	mapGeo := &memstore.MapGeoFake{}
	knowledge := &memstore.KnowledgeFake{}
	catalog := &memstore.CatalogFake{}
	fileGraph := &memstore.FileGraphFake{}
	browse := &memstore.GraphBrowseFake{}
	schema := &memstore.GraphSchemaFake{}
	snapshot := &memstore.SnapshotFake{}
	parent := &memstore.ParentEntityFake{}
	navigation := &memstore.NavigationFake{}
	dependency := &memstore.DependencyFake{}
	callGraph := &memstore.CallGraphFake{}
	relations := &memstore.EntityRelationFake{}
	quality := &memstore.QualityFake{}
	entitySearch := &memstore.EntitySearchFake{}
	flow := fakeFlowReader{}
	typeSurface := fakeTypeSurfaceReader{}
	model := NewWithReaders(Readers{
		Search:       search,
		Insights:     insights,
		Traversal:    traversal,
		Raw:          raw,
		CFG:          cfg,
		Code:         code,
		MapGeo:       mapGeo,
		Knowledge:    knowledge,
		Catalog:      catalog,
		FileGraph:    fileGraph,
		Browse:       browse,
		Schema:       schema,
		Snapshot:     snapshot,
		Parent:       parent,
		Navigation:   navigation,
		Dependency:   dependency,
		CallGraph:    callGraph,
		Relations:    relations,
		Quality:      quality,
		EntitySearch: entitySearch,
		Flow:         flow,
		TypeSurface:  typeSurface,
	})

	if got := model.SearchReader(); got != search {
		t.Fatalf("SearchReader() returned %T, want configured reader", got)
	}
	if got := model.InsightReader(); got != insights {
		t.Fatalf("InsightReader() returned %T, want configured reader", got)
	}
	if got := model.TraversalReader(); got != traversal {
		t.Fatalf("TraversalReader() returned %T, want configured reader", got)
	}
	if got := model.RawReader(); got != raw {
		t.Fatalf("RawReader() returned %T, want configured reader", got)
	}
	if got := model.CFGReader(); got != cfg {
		t.Fatalf("CFGReader() returned %T, want configured reader", got)
	}
	if got := model.CodeDisplayReader(); got != code {
		t.Fatalf("CodeDisplayReader() returned %T, want configured reader", got)
	}
	if got := model.MapGeoReader(); got != mapGeo {
		t.Fatalf("MapGeoReader() returned %T, want configured reader", got)
	}
	if got := model.KnowledgeReader(); got != knowledge {
		t.Fatalf("KnowledgeReader() returned %T, want configured reader", got)
	}
	if got := model.CatalogReader(); got != catalog {
		t.Fatalf("CatalogReader() returned %T, want configured reader", got)
	}
	if got := model.FileGraphReader(); got != fileGraph {
		t.Fatalf("FileGraphReader() returned %T, want configured reader", got)
	}
	if got := model.GraphBrowseReader(); got != browse {
		t.Fatalf("GraphBrowseReader() returned %T, want configured reader", got)
	}
	if got := model.GraphSchemaReader(); got != schema {
		t.Fatalf("GraphSchemaReader() returned %T, want configured reader", got)
	}
	if got := model.SnapshotReader(); got != snapshot {
		t.Fatalf("SnapshotReader() returned %T, want configured reader", got)
	}
	if got := model.ParentEntityReader(); got != parent {
		t.Fatalf("ParentEntityReader() returned %T, want configured reader", got)
	}
	if got := model.NavigationReader(); got != navigation {
		t.Fatalf("NavigationReader() returned %T, want configured reader", got)
	}
	if got := model.DependencyReader(); got != dependency {
		t.Fatalf("DependencyReader() returned %T, want configured reader", got)
	}
	if got := model.CallGraphReader(); got != callGraph {
		t.Fatalf("CallGraphReader() returned %T, want configured reader", got)
	}
	if got := model.EntityRelationReader(); got != relations {
		t.Fatalf("EntityRelationReader() returned %T, want configured reader", got)
	}
	if got := model.QualityReader(); got != quality {
		t.Fatalf("QualityReader() returned %T, want configured reader", got)
	}
	if got := model.EntitySearchReader(); got != entitySearch {
		t.Fatalf("EntitySearchReader() returned %T, want configured reader", got)
	}
	if got := model.FlowReader(); got != flow {
		t.Fatalf("FlowReader() returned %T, want configured reader", got)
	}
	if got := model.TypeSurfaceReader(); got != typeSurface {
		t.Fatalf("TypeSurfaceReader() returned %T, want configured reader", got)
	}
}

func TestNilModelHasNoSearchReader(t *testing.T) {
	var model *Model

	if got := model.SearchReader(); got != nil {
		t.Fatalf("SearchReader() = %T, want nil", got)
	}
	if got := model.InsightReader(); got != nil {
		t.Fatalf("InsightReader() = %T, want nil", got)
	}
	if got := model.TraversalReader(); got != nil {
		t.Fatalf("TraversalReader() = %T, want nil", got)
	}
	if got := model.RawReader(); got != nil {
		t.Fatalf("RawReader() = %T, want nil", got)
	}
	if got := model.CFGReader(); got != nil {
		t.Fatalf("CFGReader() = %T, want nil", got)
	}
	if got := model.CodeDisplayReader(); got != nil {
		t.Fatalf("CodeDisplayReader() = %T, want nil", got)
	}
	if got := model.MapGeoReader(); got != nil {
		t.Fatalf("MapGeoReader() = %T, want nil", got)
	}
	if got := model.KnowledgeReader(); got != nil {
		t.Fatalf("KnowledgeReader() = %T, want nil", got)
	}
	if got := model.CatalogReader(); got != nil {
		t.Fatalf("CatalogReader() = %T, want nil", got)
	}
	if got := model.FileGraphReader(); got != nil {
		t.Fatalf("FileGraphReader() = %T, want nil", got)
	}
	if got := model.GraphBrowseReader(); got != nil {
		t.Fatalf("GraphBrowseReader() = %T, want nil", got)
	}
	if got := model.GraphSchemaReader(); got != nil {
		t.Fatalf("GraphSchemaReader() = %T, want nil", got)
	}
	if got := model.SnapshotReader(); got != nil {
		t.Fatalf("SnapshotReader() = %T, want nil", got)
	}
	if got := model.ParentEntityReader(); got != nil {
		t.Fatalf("ParentEntityReader() = %T, want nil", got)
	}
	if got := model.NavigationReader(); got != nil {
		t.Fatalf("NavigationReader() = %T, want nil", got)
	}
	if got := model.DependencyReader(); got != nil {
		t.Fatalf("DependencyReader() = %T, want nil", got)
	}
	if got := model.CallGraphReader(); got != nil {
		t.Fatalf("CallGraphReader() = %T, want nil", got)
	}
	if got := model.EntityRelationReader(); got != nil {
		t.Fatalf("EntityRelationReader() = %T, want nil", got)
	}
	if got := model.QualityReader(); got != nil {
		t.Fatalf("QualityReader() = %T, want nil", got)
	}
	if got := model.EntitySearchReader(); got != nil {
		t.Fatalf("EntitySearchReader() = %T, want nil", got)
	}
	if got := model.FlowReader(); got != nil {
		t.Fatalf("FlowReader() = %T, want nil", got)
	}
	if got := model.TypeSurfaceReader(); got != nil {
		t.Fatalf("TypeSurfaceReader() = %T, want nil", got)
	}
}
