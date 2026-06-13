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
	"github.com/quboliu/code-scalpel/backend/pkg/graph/maptile"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

const (
	layoutReadPageSize       = 5000
	layoutWriteBatchSize     = 2000
	layoutAggregateBatchSize = 1000
	layoutLockNamespace      = int64(770021)
	// tileBuildBudget 是瓦片产线（maptile.Build + 边二次扫描）的独立预算（设计 E）：
	// 从 WithoutCancel(ctx) 派生，避免被上游 rebuild 已耗尽的 5min deadline 截断，
	// 又通过自身 timeout + Build 响应 ctx 保证不会无界跑。
	tileBuildBudget = 10 * time.Minute
)

type LayoutPrecomputer struct {
	client       *Client
	db           *sql.DB
	pollInterval time.Duration
	options      layout.Options
	// tileStore 非 nil 时，布局写盘后产整套地图瓦片并原子切版本（D6）。
	tileStore *maptile.Store
	tileOpts  maptile.Options
}

type LayoutPrecomputerOption func(*LayoutPrecomputer)

type LayoutCommunitiesData struct {
	LayoutVersion string
	Communities   []LayoutCommunityData
	Edges         []LayoutCommunityEdgeData
}

type LayoutCommunityData struct {
	ID             string
	X              float64
	Y              float64
	NodeCount      int
	InternalWeight float64
	ExternalWeight float64
}

type LayoutCommunityEdgeData struct {
	CommunityA    string
	CommunityB    string
	SemanticClass string
	EdgeCount     int
}

func NewLayoutPrecomputer(client *Client, db *sql.DB, opts ...LayoutPrecomputerOption) *LayoutPrecomputer {
	p := &LayoutPrecomputer{
		client:       client,
		db:           db,
		pollInterval: time.Second,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(p)
		}
	}
	return p
}

func WithLayoutOptions(options layout.Options) LayoutPrecomputerOption {
	return func(p *LayoutPrecomputer) {
		p.options = options
	}
}

// WithTileStore 接入地图瓦片产线（D6）：布局写盘后产瓦片并原子切版本。
func WithTileStore(store *maptile.Store, opts maptile.Options) LayoutPrecomputerOption {
	return func(p *LayoutPrecomputer) {
		p.tileStore = store
		p.tileOpts = opts
	}
}

// produceTiles 在布局写盘后产整套地图瓦片 + manifest，原子切版本、回收旧版（D6）。
// 瓦片是几何派生物，失败不回滚已落盘的布局——记 warn，等下次布局重产。边流式
// 二次扫描后聚合到文件级再物化街道，控大图成本。
func (p *LayoutPrecomputer) produceTiles(ctx context.Context, projectID uuid.UUID, version string, result *layout.Result) {
	if p.tileStore == nil || result == nil {
		return
	}
	start := time.Now()
	// 预算隔离（设计 E）：瓦片产线脱离上游 rebuild 已耗尽的 deadline，自带 10min
	// 预算；Build/读边仍尊重这个新 ctx 的取消（设计 A），不会无界跑。
	tileCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), tileBuildBudget)
	defer cancel()
	provider := &layoutProvider{client: p.client, projectID: projectID.String(), pageSize: layoutReadPageSize}
	out, err := maptile.Build(tileCtx, maptile.BuildInput{
		ProjectID:     projectID.String(),
		LayoutVersion: version,
		Result:        result,
		LayoutOpts:    p.options,
		Opts:          p.tileOpts,
	}, func(yield func(layout.Edge) error) error {
		return provider.ForEachEdge(tileCtx, yield)
	})
	if err != nil {
		slog.Warn("map tile build failed", "project_id", projectID, "version", version, "error", err)
		return
	}
	if err := p.tileStore.SaveBuild(tileCtx, projectID, out); err != nil {
		slog.Warn("map tile save failed", "project_id", projectID, "version", version, "error", err)
		return
	}
	slog.Info("map tiles produced", "project_id", projectID, "version", version,
		"tiles", len(out.Tiles), "duration", time.Since(start).String(),
		"streets", out.Stats.StreetCount, "street_fallback", out.Stats.FallbackCount,
		"grid_coarsened", out.Stats.CoarsenCount,
		"agg_dur", out.Stats.AggregateDur.String(), "grid_dur", out.Stats.GridBuildDur.String(),
		"route_dur", out.Stats.RouteDur.String())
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
	result, err := layout.Compute(ctx, provider, p.options)
	if err != nil {
		metrics.GraphLayoutBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
		return fmt.Errorf("compute layout: %w", err)
	}
	if err := p.client.WriteLayout(ctx, projectID.String(), version, result); err != nil {
		metrics.GraphLayoutBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
		return fmt.Errorf("write layout: %w", err)
	}
	p.produceTiles(ctx, projectID, version, result)
	metrics.GraphLayoutNodeCount.WithLabelValues("success").Set(float64(result.Stats.NodeCount))
	metrics.GraphLayoutBuildDuration.WithLabelValues("success").Observe(time.Since(start).Seconds())
	return nil
}

func (p *LayoutPrecomputer) ComputeProjectLayoutIncremental(ctx context.Context, projectID uuid.UUID, analysisVersion string, stats *IncrementalWriteStats) error {
	if stats == nil {
		return p.ComputeProjectLayout(ctx, projectID, analysisVersion)
	}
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

	previous, err := p.client.readExistingLayout(ctx, projectID.String())
	if err != nil {
		return fmt.Errorf("read existing layout: %w", err)
	}
	provider := &layoutProvider{
		client:    p.client,
		projectID: projectID.String(),
		pageSize:  layoutReadPageSize,
	}
	result, err := layout.ComputeIncremental(ctx, provider, previous, layout.IncrementalChangeSet{
		AddedNodeIDs:    stats.AddedNodeIDs,
		ModifiedNodeIDs: stats.ModifiedNodeIDs,
		RemovedNodeIDs:  stats.RemovedNodeIDs,
	}, p.options)
	if err != nil {
		metrics.GraphLayoutBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
		return fmt.Errorf("compute incremental layout: %w", err)
	}
	// D9 零动作档：diff 为空 → 不写盘、不顶高 layout_affecting_version。
	// 纯注解写入（未来上图）走独立 annotation_version 路径，永不进此函数。
	if result.Decision.Tier == layout.TierNone {
		slog.Info("layout incremental: zero action (empty diff)",
			"project_id", projectID, "reason", result.Decision.Reason)
		metrics.GraphLayoutBuildDuration.WithLabelValues("success").Observe(time.Since(start).Seconds())
		return nil
	}
	if result.Decision.RedrawEvent {
		slog.Warn("layout incremental: full redraw (structural change)",
			"project_id", projectID, "overlap", result.Decision.Overlap,
			"reason", result.Decision.Reason)
	}
	if err := p.client.WriteLayout(ctx, projectID.String(), version, result.Result); err != nil {
		metrics.GraphLayoutBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
		return fmt.Errorf("write incremental layout: %w", err)
	}
	p.produceTiles(ctx, projectID, version, result.Result)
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
	// 街区几何按 FileID 索引，挂到该文件的 file 节点上（D3：z2 街区尺寸/档位）。
	blockByFile := make(map[string]layout.FileBlock, len(result.Blocks))
	for _, b := range result.Blocks {
		blockByFile[b.FileID] = b
	}
	rows := make([]map[string]any, 0, len(result.Nodes))
	for _, n := range result.Nodes {
		row := map[string]any{
			"id":           n.ID,
			"x":            n.X,
			"y":            n.Y,
			"community_id": n.CommunityID,
			"version":      version,
			"level":        int64(n.Level),
			"block_x":      float64(0),
			"block_y":      float64(0),
			"block_w":      float64(0),
			"block_h":      float64(0),
			"area_tier":    int64(0),
		}
		// 文件节点带上其街区矩形左上角 + 宽高 + 面积档位。block_x/y 显式持久化，
		// 供增量档 readExistingLayout 精确重建 Blocks（S1 债 1 的几何复用前提）。
		if n.Level == layout.LevelFile {
			if b, ok := blockByFile[n.FileID]; ok {
				row["block_x"] = b.Rect.X
				row["block_y"] = b.Rect.Y
				row["block_w"] = b.Rect.W
				row["block_h"] = b.Rect.H
				row["area_tier"] = int64(b.AreaTier)
			}
		}
		rows = append(rows, row)
	}
	sortLayoutRows(rows)
	// layout_version 与 layout_affecting_version 同写：当前两者一致（几何变化才进
	// WriteLayout）；拆分语义见 layout/version.go——纯注解写入永不触达此处。
	if err := c.writeBatches(ctx, `
		UNWIND $rows AS row
		MATCH (n:Entity {project_id: $projectId, id: row.id})
		SET n.layout_x = row.x,
		    n.layout_y = row.y,
		    n.community_id = row.community_id,
		    n.layout_version = row.version,
		    n.layout_affecting_version = row.version,
		    n.layout_level = row.level,
		    n.layout_block_x = row.block_x,
		    n.layout_block_y = row.block_y,
		    n.layout_w = row.block_w,
		    n.layout_h = row.block_h,
		    n.layout_area_tier = row.area_tier
	`, rows, layoutWriteBatchSize, nil, map[string]any{"projectId": projectID}); err != nil {
		return err
	}
	if err := c.replaceCommunityAggregates(ctx, projectID, version, result); err != nil {
		return err
	}
	if err := c.replaceTrunks(ctx, projectID, version, result); err != nil {
		return err
	}
	return nil
}

func (c *Client) GetLayoutCommunities(ctx context.Context, projectID string) (*LayoutCommunitiesData, error) {
	version, err := c.latestLayoutCommunityVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if version == "" {
		return &LayoutCommunitiesData{}, nil
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		communityCursor, err := tx.Run(ctx, `
			MATCH (c:LayoutCommunity {project_id: $projectId, layout_version: $version})
			RETURN c.community_id AS id,
			       c.anchor_x AS x,
			       c.anchor_y AS y,
			       c.node_count AS node_count,
			       c.internal_weight AS internal_weight,
			       c.external_weight AS external_weight
			ORDER BY id
		`, map[string]any{"projectId": projectID, "version": version})
		if err != nil {
			return nil, err
		}
		communities := make([]LayoutCommunityData, 0)
		for communityCursor.Next(ctx) {
			r := communityCursor.Record()
			communities = append(communities, LayoutCommunityData{
				ID:             getRecordString(r, "id"),
				X:              getRecordFloat64(r, "x"),
				Y:              getRecordFloat64(r, "y"),
				NodeCount:      int(getRecordInt64(r, "node_count")),
				InternalWeight: getRecordFloat64(r, "internal_weight"),
				ExternalWeight: getRecordFloat64(r, "external_weight"),
			})
		}
		if err := communityCursor.Err(); err != nil {
			return nil, err
		}

		edgeCursor, err := tx.Run(ctx, `
			MATCH (:LayoutCommunity {project_id: $projectId, layout_version: $version})-[r:LAYOUT_COMMUNITY_EDGE]->(:LayoutCommunity {project_id: $projectId, layout_version: $version})
			RETURN r.community_a AS community_a,
			       r.community_b AS community_b,
			       r.semantic_class AS semantic_class,
			       r.edge_count AS edge_count
			ORDER BY community_a, community_b, semantic_class
		`, map[string]any{"projectId": projectID, "version": version})
		if err != nil {
			return nil, err
		}
		edges := make([]LayoutCommunityEdgeData, 0)
		for edgeCursor.Next(ctx) {
			r := edgeCursor.Record()
			edges = append(edges, LayoutCommunityEdgeData{
				CommunityA:    getRecordString(r, "community_a"),
				CommunityB:    getRecordString(r, "community_b"),
				SemanticClass: getRecordString(r, "semantic_class"),
				EdgeCount:     int(getRecordInt64(r, "edge_count")),
			})
		}
		if err := edgeCursor.Err(); err != nil {
			return nil, err
		}
		return &LayoutCommunitiesData{LayoutVersion: version, Communities: communities, Edges: edges}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*LayoutCommunitiesData), nil
}

func (c *Client) latestLayoutCommunityVersion(ctx context.Context, projectID string) (string, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (c:LayoutCommunity {project_id: $projectId})
			RETURN c.layout_version AS version
			ORDER BY version DESC
			LIMIT 1
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return "", err
		}
		if cursor.Next(ctx) {
			return getRecordString(cursor.Record(), "version"), nil
		}
		return "", cursor.Err()
	})
	if err != nil {
		return "", err
	}
	return result.(string), nil
}

func (c *Client) readExistingLayout(ctx context.Context, projectID string) (*layout.Result, error) {
	version, err := c.latestLayoutCommunityVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if version == "" {
		return nil, nil
	}
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		nodeCursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE n.layout_version = $version
			RETURN n.id AS id,
			       n.layout_x AS x,
			       n.layout_y AS y,
			       n.community_id AS community_id,
			       n.file AS file,
			       n.layout_level AS level,
			       n.layout_block_x AS block_x,
			       n.layout_block_y AS block_y,
			       n.layout_w AS block_w,
			       n.layout_h AS block_h,
			       n.layout_area_tier AS area_tier,
			       properties(n) AS props
			ORDER BY id
		`, map[string]any{"projectId": projectID, "version": version})
		if err != nil {
			return nil, err
		}
		nodes := make(map[string]layout.PositionedNode)
		packagesByCommunity := map[string]map[string]bool{}
		blocks := make([]layout.FileBlock, 0)
		for nodeCursor.Next(ctx) {
			r := nodeCursor.Record()
			id := getRecordString(r, "id")
			if id == "" {
				continue
			}
			communityID := getRecordString(r, "community_id")
			props := getRecordMap(r, "props")
			pkg := stringifyRecordValue(props["package"])
			if pkg == "" {
				pkg = stringifyRecordValue(props["package_path"])
			}
			file := getRecordString(r, "file")
			level := layout.LayoutLevel(getRecordInt64(r, "level"))
			nodes[id] = layout.PositionedNode{
				ID:          id,
				X:           getRecordFloat64(r, "x"),
				Y:           getRecordFloat64(r, "y"),
				CommunityID: communityID,
				FileID:      file,
				PackageID:   pkg,
				Level:       level,
			}
			// 文件级节点重建其街区矩形（S1 债 1：增量档冻结社区复用 previous 几何）。
			if level == layout.LevelFile {
				blockW := getRecordFloat64(r, "block_w")
				blockH := getRecordFloat64(r, "block_h")
				if blockW > 0 && blockH > 0 {
					rect := layout.Rect{
						X: getRecordFloat64(r, "block_x"),
						Y: getRecordFloat64(r, "block_y"),
						W: blockW,
						H: blockH,
					}
					blocks = append(blocks, layout.FileBlock{
						FileID:          file,
						CommunityID:     communityID,
						PackageID:       pkg,
						Rect:            rect,
						SymbolCount:     0,
						AreaTier:        int(getRecordInt64(r, "area_tier")),
						InteriorAnchorX: rect.CenterX(),
						InteriorAnchorY: rect.CenterY(),
					})
				}
			}
			if communityID != "" && pkg != "" {
				if packagesByCommunity[communityID] == nil {
					packagesByCommunity[communityID] = map[string]bool{}
				}
				packagesByCommunity[communityID][pkg] = true
			}
		}
		if err := nodeCursor.Err(); err != nil {
			return nil, err
		}
		sort.Slice(blocks, func(i, j int) bool {
			if blocks[i].CommunityID != blocks[j].CommunityID {
				return blocks[i].CommunityID < blocks[j].CommunityID
			}
			return blocks[i].FileID < blocks[j].FileID
		})

		communityCursor, err := tx.Run(ctx, `
			MATCH (c:LayoutCommunity {project_id: $projectId, layout_version: $version})
			RETURN c.community_id AS id,
			       c.anchor_x AS x,
			       c.anchor_y AS y,
			       c.node_count AS node_count,
			       c.internal_weight AS internal_weight,
			       c.external_weight AS external_weight,
			       c.bounds_x AS bounds_x,
			       c.bounds_y AS bounds_y,
			       c.bounds_w AS bounds_w,
			       c.bounds_h AS bounds_h
			ORDER BY id
		`, map[string]any{"projectId": projectID, "version": version})
		if err != nil {
			return nil, err
		}
		communities := make([]layout.Community, 0)
		for communityCursor.Next(ctx) {
			r := communityCursor.Record()
			id := getRecordString(r, "id")
			pkgs := sortedMapKeys(packagesByCommunity[id])
			communities = append(communities, layout.Community{
				ID:             id,
				AnchorX:        getRecordFloat64(r, "x"),
				AnchorY:        getRecordFloat64(r, "y"),
				PackageIDs:     pkgs,
				NodeCount:      int(getRecordInt64(r, "node_count")),
				InternalWeight: getRecordFloat64(r, "internal_weight"),
				ExternalWeight: getRecordFloat64(r, "external_weight"),
				Bounds: layout.Rect{
					X: getRecordFloat64(r, "bounds_x"),
					Y: getRecordFloat64(r, "bounds_y"),
					W: getRecordFloat64(r, "bounds_w"),
					H: getRecordFloat64(r, "bounds_h"),
				},
			})
		}
		if err := communityCursor.Err(); err != nil {
			return nil, err
		}

		trunks, err := readLayoutTrunks(ctx, tx, projectID, version)
		if err != nil {
			return nil, err
		}
		return &layout.Result{Nodes: nodes, Communities: communities, Blocks: blocks, Trunks: trunks}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*layout.Result), nil
}

// readLayoutTrunks 回读某版本的共享干道几何（S1 债 1 的增量复用前提）。
func readLayoutTrunks(ctx context.Context, tx neo4j.ManagedTransaction, projectID, version string) ([]layout.Trunk, error) {
	cursor, err := tx.Run(ctx, `
		MATCH (t:LayoutTrunk {project_id: $projectId, layout_version: $version})
		RETURN t.trunk_id AS trunk_id,
		       t.community_a AS community_a,
		       t.community_b AS community_b,
		       t.points AS points,
		       t.corner_radius AS corner_radius,
		       t.total_flow AS total_flow,
		       t.width AS width,
		       t.dominant_class AS dominant_class,
		       t.port_ax AS port_ax,
		       t.port_ay AS port_ay,
		       t.port_bx AS port_bx,
		       t.port_by AS port_by
		ORDER BY trunk_id
	`, map[string]any{"projectId": projectID, "version": version})
	if err != nil {
		return nil, err
	}
	trunks := make([]layout.Trunk, 0)
	for cursor.Next(ctx) {
		r := cursor.Record()
		flat := getRecordFloatSlice(r, "points")
		pts := make([][2]float64, 0, len(flat)/2)
		for i := 0; i+1 < len(flat); i += 2 {
			pts = append(pts, [2]float64{flat[i], flat[i+1]})
		}
		trunks = append(trunks, layout.Trunk{
			ID:            getRecordString(r, "trunk_id"),
			CommunityA:    getRecordString(r, "community_a"),
			CommunityB:    getRecordString(r, "community_b"),
			Geometry:      layout.Polyline{Points: pts, CornerRadius: getRecordFloat64(r, "corner_radius")},
			TotalFlow:     int(getRecordInt64(r, "total_flow")),
			Width:         getRecordFloat64(r, "width"),
			DominantClass: getRecordString(r, "dominant_class"),
			PortA:         [2]float64{getRecordFloat64(r, "port_ax"), getRecordFloat64(r, "port_ay")},
			PortB:         [2]float64{getRecordFloat64(r, "port_bx"), getRecordFloat64(r, "port_by")},
		})
	}
	return trunks, cursor.Err()
}

func getRecordFloatSlice(r *neo4j.Record, key string) []float64 {
	v, _ := r.Get(key)
	arr, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]float64, 0, len(arr))
	for _, e := range arr {
		switch n := e.(type) {
		case float64:
			out = append(out, n)
		case float32:
			out = append(out, float64(n))
		case int64:
			out = append(out, float64(n))
		case int:
			out = append(out, float64(n))
		}
	}
	return out
}

func sortedMapKeys(values map[string]bool) []string {
	out := make([]string, 0, len(values))
	for value := range values {
		out = append(out, value)
	}
	sort.Strings(out)
	return out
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
			"bounds_x":        c.Bounds.X,
			"bounds_y":        c.Bounds.Y,
			"bounds_w":        c.Bounds.W,
			"bounds_h":        c.Bounds.H,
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
		    c.external_weight = row.external_weight,
		    c.bounds_x = row.bounds_x,
		    c.bounds_y = row.bounds_y,
		    c.bounds_w = row.bounds_w,
		    c.bounds_h = row.bounds_h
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

// replaceTrunks 原子重建社区间共享干道网络（D5）。旧 layout_version 的 LayoutTrunk
// 整体清除后写入新版。几何折线扁平化为 [x0,y0,x1,y1,...] float 列表存储。
func (c *Client) replaceTrunks(ctx context.Context, projectID, version string, result *layout.Result) error {
	if _, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (t:LayoutTrunk {project_id: $projectId})
			DETACH DELETE t
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		_, err = cursor.Consume(ctx)
		return nil, err
	}); err != nil {
		return err
	}

	rows := make([]map[string]any, 0, len(result.Trunks))
	for ti := range result.Trunks {
		t := &result.Trunks[ti]
		pts := make([]float64, 0, len(t.Geometry.Points)*2)
		for _, p := range t.Geometry.Points {
			pts = append(pts, p[0], p[1])
		}
		rows = append(rows, map[string]any{
			"trunk_id":       t.ID,
			"community_a":    t.CommunityA,
			"community_b":    t.CommunityB,
			"points":         pts,
			"corner_radius":  t.Geometry.CornerRadius,
			"total_flow":     t.TotalFlow,
			"width":          t.Width,
			"dominant_class": t.DominantClass,
			"port_ax":        t.PortA[0],
			"port_ay":        t.PortA[1],
			"port_bx":        t.PortB[0],
			"port_by":        t.PortB[1],
		})
	}
	if len(rows) == 0 {
		return nil
	}
	return c.writeBatches(ctx, `
		UNWIND $rows AS row
		MERGE (t:LayoutTrunk {
			project_id: $projectId,
			layout_version: $version,
			trunk_id: row.trunk_id
		})
		SET t.community_a = row.community_a,
		    t.community_b = row.community_b,
		    t.points = row.points,
		    t.corner_radius = row.corner_radius,
		    t.total_flow = row.total_flow,
		    t.width = row.width,
		    t.dominant_class = row.dominant_class,
		    t.port_ax = row.port_ax,
		    t.port_ay = row.port_ay,
		    t.port_bx = row.port_bx,
		    t.port_by = row.port_by
	`, rows, layoutAggregateBatchSize, nil, map[string]any{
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

func getRecordFloat64(r *neo4j.Record, key string) float64 {
	v, _ := r.Get(key)
	switch n := v.(type) {
	case float64:
		return n
	case float32:
		return float64(n)
	case int64:
		return float64(n)
	case int:
		return float64(n)
	default:
		return 0
	}
}

func getRecordBool(r *neo4j.Record, key string) bool {
	v, _ := r.Get(key)
	b, _ := v.(bool)
	return b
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
