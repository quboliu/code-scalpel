package neo4jstore

import (
	"context"
	"fmt"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// InsightAdapter satisfies query.InsightReader against Neo4j. It is the single
// author of the graph-statistics Cypher (moved here out of the agent tool's raw
// ExecuteRead — slice S-2). All queries are project-scoped via a bound param.
type InsightAdapter struct {
	client *neo4jclient.Client
}

func NewInsightAdapter(client *neo4jclient.Client) *InsightAdapter {
	return &InsightAdapter{client: client}
}

var _ query.InsightReader = (*InsightAdapter)(nil)

func (a *InsightAdapter) GraphStatistics(ctx context.Context, projectID string) (query.GraphStats, error) {
	var stats query.GraphStats

	nodesByType, err := a.countByKey(ctx, projectID,
		`MATCH (n {project_id: $pid})
		 RETURN labels(n)[0] AS key, count(n) AS cnt
		 ORDER BY cnt DESC`)
	if err != nil {
		return stats, fmt.Errorf("node stats query failed: %w", err)
	}
	edgesByType, err := a.countByKey(ctx, projectID,
		`MATCH (a {project_id: $pid})-[r]->(b {project_id: $pid})
		 RETURN type(r) AS key, count(r) AS cnt
		 ORDER BY cnt DESC`)
	if err != nil {
		return stats, fmt.Errorf("edge stats query failed: %w", err)
	}

	totals, err := a.client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		res, err := tx.Run(ctx,
			`MATCH (n {project_id: $pid})
			 OPTIONAL MATCH (n)-[r]->({project_id: $pid})
			 RETURN count(DISTINCT n) AS nodes, count(r) AS edges`,
			map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		if res.Next(ctx) {
			rec := res.Record()
			nodes, _ := rec.Get("nodes")
			edges, _ := rec.Get("edges")
			return [2]int{toInt(nodes), toInt(edges)}, nil
		}
		return [2]int{0, 0}, nil
	})
	if err != nil {
		return stats, err
	}
	t := totals.([2]int)

	stats.NodesByType = nodesByType
	stats.EdgesByType = edgesByType
	stats.TotalNodes = t[0]
	stats.TotalEdges = t[1]
	return stats, nil
}

func (a *InsightAdapter) ProjectInsights(ctx context.Context, projectID string, limit int) (*query.GraphInsights, error) {
	result, err := a.client.GetProjectInsights(ctx, projectID, limit)
	if err != nil {
		return nil, err
	}
	return mapGraphInsights(result), nil
}

func (a *InsightAdapter) InsightDrilldown(ctx context.Context, projectID string, selector query.InsightSelector, limit int) (*query.InsightDrilldown, error) {
	result, err := a.client.GetInsightDrilldown(ctx, projectID, mapInsightSelector(selector), limit)
	if err != nil {
		return nil, err
	}
	return mapInsightDrilldown(result), nil
}

func mapGraphInsights(in *neo4jclient.GraphInsights) *query.GraphInsights {
	if in == nil {
		return nil
	}
	return &query.GraphInsights{
		Summary:           mapGraphInsightsSummary(in.Summary),
		HotLibraries:      mapHotspotItems(in.HotLibraries),
		HotPackages:       mapHotspotItems(in.HotPackages),
		HotFiles:          mapHotspotItems(in.HotFiles),
		HotFunctions:      mapHotspotItems(in.HotFunctions),
		CrossPackageCalls: mapCallPairItems(in.CrossPackageCalls),
		EntryFunctions:    mapHotspotItems(in.EntryFunctions),
		CyclicPackages:    mapCycleItems(in.CyclicPackages),
	}
}

func mapGraphInsightsSummary(in neo4jclient.GraphInsightsSummary) query.GraphInsightsSummary {
	return query.GraphInsightsSummary{
		Packages:   in.Packages,
		Functions:  in.Functions,
		Methods:    in.Methods,
		Calls:      in.Calls,
		References: in.References,
		Reads:      in.Reads,
		Writes:     in.Writes,
	}
}

func mapHotspotItems(in []neo4jclient.HotspotItem) []query.HotspotItem {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.HotspotItem, 0, len(in))
	for _, item := range in {
		out = append(out, query.HotspotItem{
			ID:            item.ID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			File:          item.File,
			NodeType:      item.NodeType,
			EntityCount:   item.EntityCount,
			IncomingCalls: item.IncomingCalls,
			OutgoingCalls: item.OutgoingCalls,
			References:    item.References,
			Score:         item.Score,
		})
	}
	return out
}

func mapCallPairItems(in []neo4jclient.CallPairItem) []query.CallPairItem {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CallPairItem, 0, len(in))
	for _, item := range in {
		out = append(out, query.CallPairItem{
			Source: item.Source,
			Target: item.Target,
			Calls:  item.Calls,
			Score:  item.Score,
		})
	}
	return out
}

func mapCycleItems(in []neo4jclient.CycleItem) []query.CycleItem {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.CycleItem, 0, len(in))
	for _, item := range in {
		out = append(out, query.CycleItem{
			Left:       item.Left,
			Right:      item.Right,
			CallsLeft:  item.CallsLeft,
			CallsRight: item.CallsRight,
			Score:      item.Score,
		})
	}
	return out
}

func mapInsightSelector(in query.InsightSelector) neo4jclient.InsightSelector {
	return neo4jclient.InsightSelector{
		Kind:   in.Kind,
		ID:     in.ID,
		Key:    in.Key,
		Target: in.Target,
	}
}

func mapInsightDrilldown(in *neo4jclient.InsightDrilldown) *query.InsightDrilldown {
	if in == nil {
		return nil
	}
	return &query.InsightDrilldown{
		Kind:     in.Kind,
		Title:    in.Title,
		Subtitle: in.Subtitle,
		Outgoing: mapDrilldownLinks(in.Outgoing),
		Incoming: mapDrilldownLinks(in.Incoming),
	}
}

func mapDrilldownLinks(in []neo4jclient.DrilldownLink) []query.DrilldownLink {
	if len(in) == 0 {
		return nil
	}
	out := make([]query.DrilldownLink, 0, len(in))
	for _, item := range in {
		out = append(out, query.DrilldownLink{
			ID:            item.ID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			File:          item.File,
			NodeType:      item.NodeType,
			Calls:         item.Calls,
		})
	}
	return out
}

func (a *InsightAdapter) countByKey(ctx context.Context, projectID, cypher string) ([]query.TypeCount, error) {
	result, err := a.client.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		res, err := tx.Run(ctx, cypher, map[string]any{"pid": projectID})
		if err != nil {
			return nil, err
		}
		var out []query.TypeCount
		for res.Next(ctx) {
			rec := res.Record()
			key, _ := rec.Get("key")
			cnt, _ := rec.Get("cnt")
			out = append(out, query.TypeCount{Type: asString(key), Count: toInt(cnt)})
		}
		return out, nil
	})
	if err != nil {
		return nil, err
	}
	return result.([]query.TypeCount), nil
}
