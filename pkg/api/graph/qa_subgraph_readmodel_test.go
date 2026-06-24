package graph

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

type scriptedUnifiedQARunner struct {
	events []agent.Event
}

func (r scriptedUnifiedQARunner) RunQA(context.Context, uuid.UUID, uuid.UUID, string, uuid.UUID, map[string]string) (uuid.UUID, error) {
	return uuid.Nil, nil
}

func (r scriptedUnifiedQARunner) SubscribeSession(uuid.UUID) chan agent.Event {
	ch := make(chan agent.Event, len(r.events))
	for _, ev := range r.events {
		ch <- ev
	}
	return ch
}

func (scriptedUnifiedQARunner) UnsubscribeSession(uuid.UUID, chan agent.Event) {}

func (scriptedUnifiedQARunner) GetSession(uuid.UUID) (*agent.SessionResult, error) {
	return &agent.SessionResult{Status: "running"}, nil
}

func TestUnifiedQARelayUsesInjectedBrowseReaderForSubgraphEdges(t *testing.T) {
	projectID := uuid.New()
	sessionID := uuid.New()
	key := memstore.SubgraphByEntityIDsKey(projectID.String(), []string{"e1", "e2"})
	reader := &memstore.GraphBrowseFake{
		SubgraphsByEntityIDs: map[string]*neo4jclient.GraphData{
			key: {
				Edges: []neo4jclient.Edge{{Source: "e1", Target: "e2", Type: "CALLS"}},
			},
		},
	}
	runner := scriptedUnifiedQARunner{events: []agent.Event{
		{Type: "step_complete", Data: agent.StepCompleteData{
			StepType: "act",
			ToolName: "search_entities",
			Status:   "success",
			Result: []query.EntitySummary{
				{ID: "e1", Name: "Caller", Kind: "Function"},
				{ID: "e2", Name: "Callee", Kind: "Function"},
			},
		}},
		{Type: "session_done", Data: agent.SessionDoneData{Status: "success"}},
	}}
	svc := &Service{browseReader: reader, unifiedQARunner: runner}

	var events []rag.QAEvent
	svc.relayUnifiedQAEvents(context.Background(), projectID, sessionID, nil, func(e rag.QAEvent) {
		events = append(events, e)
	})

	if len(reader.SubgraphEntityIDCalls) != 1 {
		t.Fatalf("subgraph calls = %#v, want one call", reader.SubgraphEntityIDCalls)
	}
	call := reader.SubgraphEntityIDCalls[0]
	if call.ProjectID != projectID.String() || len(call.EntityIDs) != 2 || call.EntityIDs[0] != "e1" || call.EntityIDs[1] != "e2" {
		t.Fatalf("subgraph call = %#v, want project + entity ids from QA typed results", call)
	}
	graphEvent := findType(events, "graph")
	if graphEvent == nil {
		t.Fatalf("expected graph event, got %+v", events)
	}
	edges := graphEvent.Data.(map[string]any)["edges"].([]map[string]any)
	if len(edges) != 1 || edges[0]["source"] != "e1" || edges[0]["target"] != "e2" || edges[0]["type"] != "CALLS" {
		t.Fatalf("graph edges = %#v, want injected subgraph edge", edges)
	}
}

func TestEnrichResponseWithGraphUsesInjectedBrowseReaderByName(t *testing.T) {
	projectID := uuid.New().String()
	key := memstore.SubgraphByNamesKey(projectID, []string{"Alpha", "Beta"})
	reader := &memstore.GraphBrowseFake{
		SubgraphsByNames: map[string]*neo4jclient.GraphData{
			key: {
				Nodes: []neo4jclient.Node{{ID: "n1", Type: "Function", Name: "Alpha"}, {ID: "n2", Type: "Function", Name: "Beta"}},
				Edges: []neo4jclient.Edge{{Source: "n1", Target: "n2", Type: "REFERENCES"}},
			},
		},
	}
	svc := &Service{browseReader: reader}
	resp := &QAResponse{Sources: []QASource{
		{Name: "Beta"},
		{Name: "Alpha"},
		{Name: "Alpha"},
	}}

	svc.enrichResponseWithGraph(context.Background(), projectID, resp)

	if len(reader.SubgraphByNameCalls) != 1 {
		t.Fatalf("subgraph-by-name calls = %#v, want one call", reader.SubgraphByNameCalls)
	}
	call := reader.SubgraphByNameCalls[0]
	if call.ProjectID != projectID || len(call.Names) != 2 || call.Names[0] != "Alpha" || call.Names[1] != "Beta" {
		t.Fatalf("subgraph-by-name call = %#v, want sorted de-duplicated source names", call)
	}
	if resp.Graph == nil || len(resp.Graph.Nodes) != 2 || len(resp.Graph.Edges) != 1 {
		t.Fatalf("response graph = %#v, want injected graph data", resp.Graph)
	}
	if resp.Graph.Edges[0].Type != "REFERENCES" {
		t.Fatalf("edge type = %q, want REFERENCES", resp.Graph.Edges[0].Type)
	}
}
