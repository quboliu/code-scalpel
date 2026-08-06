package graph

import (
	"context"
	"errors"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

type serviceTestReadModel struct {
	raw          query.RawReader
	insights     query.InsightReader
	traversal    query.TraversalReader
	cfg          query.CFGReader
	code         query.CodeDisplayReader
	mapGeo       query.MapGeoReader
	knowledge    query.KnowledgeReader
	catalog      query.CatalogReader
	fileGraph    query.FileGraphReader
	browse       query.GraphBrowseReader
	schema       query.GraphSchemaReader
	snapshot     query.SnapshotReader
	navigation   query.NavigationReader
	dependency   query.DependencyReader
	callGraph    query.CallGraphReader
	relations    query.EntityRelationReader
	quality      query.QualityReader
	entitySearch query.EntitySearchReader
}

func (m serviceTestReadModel) RawReader() query.RawReader                 { return m.raw }
func (m serviceTestReadModel) InsightReader() query.InsightReader         { return m.insights }
func (m serviceTestReadModel) TraversalReader() query.TraversalReader     { return m.traversal }
func (m serviceTestReadModel) CFGReader() query.CFGReader                 { return m.cfg }
func (m serviceTestReadModel) CodeDisplayReader() query.CodeDisplayReader { return m.code }
func (m serviceTestReadModel) MapGeoReader() query.MapGeoReader           { return m.mapGeo }
func (m serviceTestReadModel) KnowledgeReader() query.KnowledgeReader     { return m.knowledge }
func (m serviceTestReadModel) CatalogReader() query.CatalogReader         { return m.catalog }
func (m serviceTestReadModel) FileGraphReader() query.FileGraphReader     { return m.fileGraph }
func (m serviceTestReadModel) GraphBrowseReader() query.GraphBrowseReader { return m.browse }
func (m serviceTestReadModel) GraphSchemaReader() query.GraphSchemaReader { return m.schema }
func (m serviceTestReadModel) SnapshotReader() query.SnapshotReader       { return m.snapshot }
func (m serviceTestReadModel) NavigationReader() query.NavigationReader   { return m.navigation }
func (m serviceTestReadModel) DependencyReader() query.DependencyReader   { return m.dependency }
func (m serviceTestReadModel) CallGraphReader() query.CallGraphReader     { return m.callGraph }
func (m serviceTestReadModel) EntityRelationReader() query.EntityRelationReader {
	return m.relations
}
func (m serviceTestReadModel) QualityReader() query.QualityReader { return m.quality }
func (m serviceTestReadModel) EntitySearchReader() query.EntitySearchReader {
	return m.entitySearch
}

func TestServiceWithReadModelUsesInjectedReaders(t *testing.T) {
	cfg := &memstore.CFGFake{
		Data: map[string]map[string]query.CFGData{
			"p1": {
				"fn1": {Blocks: []query.CFGBlockRow{{ID: "bb1", Name: "BB1"}}},
			},
		},
	}
	navigation := &memstore.NavigationFake{}
	dependency := &memstore.DependencyFake{}
	callGraph := &memstore.CallGraphFake{}
	relations := &memstore.EntityRelationFake{}
	quality := &memstore.QualityFake{}
	snapshot := &memstore.SnapshotFake{}
	svc := NewService(nil, config.GraphConfig{}).WithReadModel(serviceTestReadModel{
		raw:        memstore.RawFake{},
		cfg:        cfg,
		snapshot:   snapshot,
		navigation: navigation,
		dependency: dependency,
		callGraph:  callGraph,
		relations:  relations,
		quality:    quality,
	})

	if svc.navigationReader != navigation {
		t.Fatalf("navigationReader = %T, want injected reader", svc.navigationReader)
	}
	if svc.dependencyReader != dependency {
		t.Fatalf("dependencyReader = %T, want injected reader", svc.dependencyReader)
	}
	if svc.callGraphReader != callGraph {
		t.Fatalf("callGraphReader = %T, want injected reader", svc.callGraphReader)
	}
	if svc.entityRelationReader != relations {
		t.Fatalf("entityRelationReader = %T, want injected reader", svc.entityRelationReader)
	}
	if svc.qualityReader != quality {
		t.Fatalf("qualityReader = %T, want injected reader", svc.qualityReader)
	}
	if svc.snapshotReader != snapshot {
		t.Fatalf("snapshotReader = %T, want injected reader", svc.snapshotReader)
	}

	if _, err := svc.rawCypher(context.Background(), "p1", "MATCH (n) RETURN n", 10); !errors.Is(err, query.ErrRawUnsupported) {
		t.Fatalf("rawCypher err = %v, want ErrRawUnsupported from injected raw reader", err)
	}

	got, err := svc.functionCFG(context.Background(), "p1", "fn1")
	if err != nil {
		t.Fatalf("functionCFG returned error: %v", err)
	}
	if len(got.Blocks) != 1 || got.Blocks[0].ID != "bb1" {
		t.Fatalf("functionCFG returned %+v, want injected CFG data", got)
	}
}

func TestServiceReadModelMissingReturnsConfiguredError(t *testing.T) {
	svc := NewService(nil, config.GraphConfig{})

	if _, err := svc.rawCypher(context.Background(), "p1", "MATCH (n) RETURN n", 10); !errors.Is(err, ErrGraphReadModelNotConfigured) {
		t.Fatalf("rawCypher err = %v, want ErrGraphReadModelNotConfigured", err)
	}
	if _, err := svc.functionCFG(context.Background(), "p1", "fn1"); !errors.Is(err, ErrGraphReadModelNotConfigured) {
		t.Fatalf("functionCFG err = %v, want ErrGraphReadModelNotConfigured", err)
	}
}
