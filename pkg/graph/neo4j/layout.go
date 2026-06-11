package neo4j

import (
	"context"
	"database/sql"
	"fmt"
	"hash/fnv"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

const (
	layoutReadPageSize       = 5000
	layoutWriteBatchSize     = 2000
	layoutAggregateBatchSize = 1000
	layoutLockNamespace      = int64(770021)
)

type LayoutPrecomputer struct {
	client       *Client
	db           *sql.DB
	pollInterval time.Duration
}

func NewLayoutPrecomputer(client *Client, db *sql.DB) *LayoutPrecomputer {
	return &LayoutPrecomputer{
		client:       client,
		db:           db,
		pollInterval: time.Second,
	}
}

func (p *LayoutPrecomputer) ComputeProjectLayout(ctx context.Context, projectID uuid.UUID, analysisVersion string) error {
	if p == nil || p.client == nil {
		return fmt.Errorf("layout precomputer is not configured")
	}
	version := strings.TrimSpace(analysisVersion)
	if version == "" {
		return fmt.Errorf("analysis version is empty")
	}

	start := time.Now()
	var release func(context.Context) error
	var err error
	if p.db != nil {
		release, err = p.acquireProjectLock(ctx, projectID)
		if err != nil {
			return err
		}
		defer func() {
			releaseCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if unlockErr := release(releaseCtx); unlockErr != nil {
				slog.Warn("layout advisory lock release failed", "project_id", projectID, "error", unlockErr)
			}
		}()
	}

	provider := &layoutProvider{
		client:    p.client,
		projectID: projectID.String(),
		pageSize:  layoutReadPageSize,
	}
	result, err := layout.Compute(ctx, provider, layout.Options{})
	if err != nil {
		metrics.GraphLayoutBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
		return fmt.Errorf("compute layout: %w", err)
	}
	if err := p.client.WriteLayout(ctx, projectID.String(), version, result); err != nil {
		metrics.GraphLayoutBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
		return fmt.Errorf("write layout: %w", err)
	}
	metrics.GraphLayoutNodeCount.WithLabelValues("success").Set(float64(result.Stats.NodeCount))
	metrics.GraphLayoutBuildDuration.WithLabelValues("success").Observe(time.Since(start).Seconds())
	return nil
}

func (p *LayoutPrecomputer) acquireProjectLock(ctx context.Context, projectID uuid.UUID) (func(context.Context) error, error) {
	key := projectLockKey(projectID)
	for {
		conn, err := p.db.Conn(ctx)
		if err != nil {
			return nil, fmt.Errorf("open layout advisory lock connection: %w", err)
		}
		var locked bool
		if err := conn.QueryRowContext(ctx,
			"SELECT pg_try_advisory_lock($1, $2)",
			layoutLockNamespace,
			key,
		).Scan(&locked); err != nil {
			_ = conn.Close()
			return nil, fmt.Errorf("try layout advisory lock: %w", err)
		}
		if locked {
			return func(releaseCtx context.Context) error {
				defer conn.Close()
				var unlocked bool
				if err := conn.QueryRowContext(releaseCtx,
					"SELECT pg_advisory_unlock($1, $2)",
					layoutLockNamespace,
					key,
				).Scan(&unlocked); err != nil {
					return err
				}
				if !unlocked {
					return fmt.Errorf("layout advisory lock was not held")
				}
				return nil
			}, nil
		}
		_ = conn.Close()
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(p.pollInterval):
		}
	}
}

func projectLockKey(projectID uuid.UUID) int {
	h := fnv.New32a()
	_, _ = h.Write([]byte(projectID.String()))
	return int(int32(h.Sum32()))
}

type layoutProvider struct {
	client    *Client
	projectID string
	pageSize  int
}

func (p *layoutProvider) ForEachNode(ctx context.Context, yield func(layout.Node) error) error {
	after := int64(-1)
	for {
		rows, next, err := p.client.readLayoutNodesPage(ctx, p.projectID, after, p.pageSize)
		if err != nil {
			return err
		}
		for _, row := range rows {
			if err := yield(row); err != nil {
				return err
			}
		}
		if len(rows) == 0 || next == after {
			return nil
		}
		after = next
	}
}

func (p *layoutProvider) ForEachEdge(ctx context.Context, yield func(layout.Edge) error) error {
	after := int64(-1)
	for {
		rows, next, err := p.client.readLayoutEdgesPage(ctx, p.projectID, after, p.pageSize)
		if err != nil {
			return err
		}
		for _, row := range rows {
			if err := yield(row); err != nil {
				return err
			}
		}
		if len(rows) == 0 || next == after {
			return nil
		}
		after = next
	}
}

func (c *Client) readLayoutNodesPage(ctx context.Context, projectID string, after int64, limit int) ([]layout.Node, int64, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			  AND id(n) > $after
			  AND (
			       n:Package OR n:Module OR n:File OR n:Class OR n:Struct OR n:Interface OR
			       n:Function OR n:Method OR n:Variable OR n:Constant OR n:Enum OR
			       n:TypeAlias OR n:Field OR n:NamedType
			  )
			RETURN id(n) AS neo_id,
			       n.id AS id,
			       n.name AS name,
			       n.qualified_name AS qualified_name,
			       n.file AS file,
			       properties(n) AS props,
			       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
			ORDER BY neo_id
			LIMIT $limit
		`, map[string]any{
			"projectId": projectID,
			"after":     after,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}
		var rows []layout.Node
		next := after
		for cursor.Next(ctx) {
			r := cursor.Record()
			neoID := getRecordInt64(r, "neo_id")
			if neoID > next {
				next = neoID
			}
			id := getRecordString(r, "id")
			kind := layout.NodeKind(getRecordString(r, "kind"))
			file := getRecordString(r, "file")
			props := getRecordMap(r, "props")
			pkg := stringifyRecordValue(props["package"])
			if pkg == "" {
				pkg = stringifyRecordValue(props["package_path"])
			}
			rows = append(rows, layout.Node{
				ID:            id,
				Kind:          kind,
				Name:          getRecordString(r, "name"),
				QualifiedName: getRecordString(r, "qualified_name"),
				PackageID:     pkg,
				FileID:        file,
				FilePath:      file,
			})
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}
		return layoutPageResult[layout.Node]{rows: rows, next: next}, nil
	})
	if err != nil {
		return nil, after, err
	}
	page := result.(layoutPageResult[layout.Node])
	return page.rows, page.next, nil
}

func (c *Client) readLayoutEdgesPage(ctx context.Context, projectID string, after int64, limit int) ([]layout.Edge, int64, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			WHERE NOT a:Deleted AND NOT b:Deleted
			  AND id(r) > $after
			  AND (
			       a:Package OR a:Module OR a:File OR a:Class OR a:Struct OR a:Interface OR
			       a:Function OR a:Method OR a:Variable OR a:Constant OR a:Enum OR
			       a:TypeAlias OR a:Field OR a:NamedType
			  )
			  AND (
			       b:Package OR b:Module OR b:File OR b:Class OR b:Struct OR b:Interface OR
			       b:Function OR b:Method OR b:Variable OR b:Constant OR b:Enum OR
			       b:TypeAlias OR b:Field OR b:NamedType
			  )
			RETURN id(r) AS rel_id, a.id AS source, b.id AS target, type(r) AS kind
			ORDER BY rel_id
			LIMIT $limit
		`, map[string]any{
			"projectId": projectID,
			"after":     after,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}
		var rows []layout.Edge
		next := after
		for cursor.Next(ctx) {
			r := cursor.Record()
			relID := getRecordInt64(r, "rel_id")
			if relID > next {
				next = relID
			}
			rows = append(rows, layout.Edge{
				SourceID: getRecordString(r, "source"),
				TargetID: getRecordString(r, "target"),
				Kind:     getRecordString(r, "kind"),
				Weight:   1,
			})
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}
		return layoutPageResult[layout.Edge]{rows: rows, next: next}, nil
	})
	if err != nil {
		return nil, after, err
	}
	page := result.(layoutPageResult[layout.Edge])
	return page.rows, page.next, nil
}

type layoutPageResult[T any] struct {
	rows []T
	next int64
}

func (c *Client) WriteLayout(ctx context.Context, projectID, version string, result *layout.Result) error {
	if result == nil {
		return fmt.Errorf("layout result is nil")
	}
	rows := make([]map[string]any, 0, len(result.Nodes))
	for _, n := range result.Nodes {
		rows = append(rows, map[string]any{
			"id":           n.ID,
			"x":            n.X,
			"y":            n.Y,
			"community_id": n.CommunityID,
			"version":      version,
		})
	}
	sortLayoutRows(rows)
	if err := c.writeBatches(ctx, `
		UNWIND $rows AS row
		MATCH (n:Entity {project_id: $projectId, id: row.id})
		SET n.layout_x = row.x,
		    n.layout_y = row.y,
		    n.community_id = row.community_id,
		    n.layout_version = row.version
	`, rows, layoutWriteBatchSize, nil, map[string]any{"projectId": projectID}); err != nil {
		return err
	}
	if err := c.replaceCommunityAggregates(ctx, projectID, version, result); err != nil {
		return err
	}
	return nil
}

func (c *Client) replaceCommunityAggregates(ctx context.Context, projectID, version string, result *layout.Result) error {
	if _, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (c:LayoutCommunity {project_id: $projectId})
			DETACH DELETE c
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		_, err = cursor.Consume(ctx)
		return nil, err
	}); err != nil {
		return err
	}

	communityRows := make([]map[string]any, 0, len(result.Communities))
	for _, c := range result.Communities {
		communityRows = append(communityRows, map[string]any{
			"community_id":    c.ID,
			"anchor_x":        c.AnchorX,
			"anchor_y":        c.AnchorY,
			"node_count":      c.NodeCount,
			"internal_weight": c.InternalWeight,
			"external_weight": c.ExternalWeight,
		})
	}
	if err := c.writeBatches(ctx, `
		UNWIND $rows AS row
		MERGE (c:LayoutCommunity {
			project_id: $projectId,
			layout_version: $version,
			community_id: row.community_id
		})
		SET c.anchor_x = row.anchor_x,
		    c.anchor_y = row.anchor_y,
		    c.node_count = row.node_count,
		    c.internal_weight = row.internal_weight,
		    c.external_weight = row.external_weight
	`, communityRows, layoutAggregateBatchSize, nil, map[string]any{
		"projectId": projectID,
		"version":   version,
	}); err != nil {
		return err
	}

	aggregateRows := make([]map[string]any, 0, len(result.Aggregates))
	for _, a := range result.Aggregates {
		aggregateRows = append(aggregateRows, map[string]any{
			"community_a":    a.CommunityA,
			"community_b":    a.CommunityB,
			"semantic_class": a.SemanticClass,
			"edge_count":     a.Weight,
		})
	}
	return c.writeBatches(ctx, `
		UNWIND $rows AS row
		MATCH (a:LayoutCommunity {
			project_id: $projectId,
			layout_version: $version,
			community_id: row.community_a
		})
		MATCH (b:LayoutCommunity {
			project_id: $projectId,
			layout_version: $version,
			community_id: row.community_b
		})
		MERGE (a)-[r:LAYOUT_COMMUNITY_EDGE {semantic_class: row.semantic_class}]->(b)
		SET r.project_id = $projectId,
		    r.layout_version = $version,
		    r.community_a = row.community_a,
		    r.community_b = row.community_b,
		    r.edge_count = row.edge_count
	`, aggregateRows, layoutAggregateBatchSize, nil, map[string]any{
		"projectId": projectID,
		"version":   version,
	})
}

func sortLayoutRows(rows []map[string]any) {
	sort.Slice(rows, func(i, j int) bool {
		return fmt.Sprint(rows[i]["id"]) < fmt.Sprint(rows[j]["id"])
	})
}

func getRecordInt64(r *neo4j.Record, key string) int64 {
	v, _ := r.Get(key)
	switch n := v.(type) {
	case int64:
		return n
	case int:
		return int64(n)
	default:
		return 0
	}
}

func getRecordMap(r *neo4j.Record, key string) map[string]any {
	v, _ := r.Get(key)
	if m, ok := v.(map[string]any); ok {
		return m
	}
	return nil
}

func stringifyRecordValue(v any) string {
	switch value := v.(type) {
	case string:
		return value
	case fmt.Stringer:
		return value.String()
	case nil:
		return ""
	default:
		return fmt.Sprint(value)
	}
}
