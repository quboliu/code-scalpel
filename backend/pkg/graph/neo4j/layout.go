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
	// layouter 是力导向布局引擎（pkg/graph/layout/forcemap 子进程实现，ADR 0023 修订三 / M1）。
	layouter layout.Layouter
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

// WithLayouter 注入力导向布局引擎（ADR 0023 修订三 / M1）。未注入则 Compute 报错（fail-closed，
// 不静默退化为无布局）。
func WithLayouter(l layout.Layouter) LayoutPrecomputerOption {
	return func(p *LayoutPrecomputer) {
		p.layouter = l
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
	out, err := maptile.Build(tileCtx, maptile.BuildInput{
		ProjectID:     projectID.String(),
		LayoutVersion: version,
		Result:        result,
		LayoutOpts:    p.options,
		Opts:          p.tileOpts,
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
		"intra_edges", out.Stats.IntraEdgeCount, "inter_edges", out.Stats.InterEdgeCount,
		"bucket_dur", out.Stats.BucketDur.String())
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
	result, err := layout.Compute(ctx, provider, p.layouter, p.options)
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
	result, err := layout.ComputeIncremental(ctx, provider, p.layouter, previous, layout.IncrementalChangeSet{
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
	if err := c.replaceEdgeRoutes(ctx, projectID, version, result); err != nil {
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

// LatestLayoutVersion 取项目最新固化布局版本号（廉价单查询）。地图 GeoJSON 缓存键用——
// 据此判断缓存是否仍有效，避免每次重算读时派生。
func (c *Client) LatestLayoutVersion(ctx context.Context, projectID string) (string, error) {
	return c.latestLayoutCommunityVersion(ctx, projectID)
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

// readExistingLayout 回读最新版本的固化布局（方案二增量链复用）。
func (c *Client) readExistingLayout(ctx context.Context, projectID string) (*layout.Result, error) {
	result, _, err := c.ReadLayoutGeometry(ctx, projectID)
	return result, err
}

// ReadLayoutGeometry 回读最新版本固化布局几何（M2 GeoJSON 端点用）：返回 *layout.Result
// （世界坐标 + 社区 bounds + 直线边路由）+ 版本号。无地图返回 (nil, "", nil)。
// 只读 M1 固化几何，绝不重算布局（ADR 0023 修订三：布局是地基，UI 读几何换皮）。
func (c *Client) ReadLayoutGeometry(ctx context.Context, projectID string) (*layout.Result, string, error) {
	version, err := c.latestLayoutCommunityVersion(ctx, projectID)
	if err != nil {
		return nil, "", err
	}
	if version == "" {
		return nil, "", nil
	}
	result, err := c.readLayoutByVersion(ctx, projectID, version)
	if err != nil {
		return nil, "", err
	}
	return result, version, nil
}

// readLayoutByVersion 回读指定 layout_version 的固化布局，重建 *layout.Result
// （节点世界坐标 + 街区矩形 + 社区 bounds + 边路由）。readExistingLayout 与
// ReadLayoutGeometry 共用，零重复。
func (c *Client) readLayoutByVersion(ctx context.Context, projectID, version string) (*layout.Result, error) {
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
			if pkg == "" {
				// File 节点无 package 属性，包归属由路径目录承载
				// （pkg/api/graph/x.go → pkg/api/graph）。区标签据此算主导包。
				pkg = packageFromFilePath(file)
			}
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

		routes, err := readLayoutEdgeRoutes(ctx, tx, projectID, version)
		if err != nil {
			return nil, err
		}
		return &layout.Result{Nodes: nodes, Communities: communities, Blocks: blocks, EdgeRoutes: routes}, nil
	})
	if err != nil {
		return nil, err
	}
	return result.(*layout.Result), nil
}

// readLayoutEdgeRoutes 回读某版本的 ELK 边路由（增量复用前提 + R2 瓦片产线源）。
func readLayoutEdgeRoutes(ctx context.Context, tx neo4j.ManagedTransaction, projectID, version string) ([]layout.EdgeRoute, error) {
	cursor, err := tx.Run(ctx, `
		MATCH (r:LayoutEdgeRoute {project_id: $projectId, layout_version: $version})
		RETURN r.source_id AS source_id,
		       r.target_id AS target_id,
		       r.semantic_class AS semantic_class,
		       r.cross_community AS cross_community,
		       r.points AS points,
		       r.source_port_x AS source_port_x,
		       r.source_port_y AS source_port_y,
		       r.target_port_x AS target_port_x,
		       r.target_port_y AS target_port_y,
		       r.arrow AS arrow,
		       r.weight AS weight,
		       r.community_a AS community_a,
		       r.community_b AS community_b,
		       r.corner_radius AS corner_radius
		ORDER BY source_id, target_id, semantic_class
	`, map[string]any{"projectId": projectID, "version": version})
	if err != nil {
		return nil, err
	}
	routes := make([]layout.EdgeRoute, 0)
	for cursor.Next(ctx) {
		rec := cursor.Record()
		flat := getRecordFloatSlice(rec, "points")
		pts := make([][2]float64, 0, len(flat)/2)
		for i := 0; i+1 < len(flat); i += 2 {
			pts = append(pts, [2]float64{flat[i], flat[i+1]})
		}
		routes = append(routes, layout.EdgeRoute{
			SourceID:       getRecordString(rec, "source_id"),
			TargetID:       getRecordString(rec, "target_id"),
			SemanticClass:  getRecordString(rec, "semantic_class"),
			CrossCommunity: getRecordBool(rec, "cross_community"),
			Points:         pts,
			SourcePort:     [2]float64{getRecordFloat64(rec, "source_port_x"), getRecordFloat64(rec, "source_port_y")},
			TargetPort:     [2]float64{getRecordFloat64(rec, "target_port_x"), getRecordFloat64(rec, "target_port_y")},
			Arrow:          int(getRecordInt64(rec, "arrow")),
			Weight:         int(getRecordInt64(rec, "weight")),
			CommunityA:     getRecordString(rec, "community_a"),
			CommunityB:     getRecordString(rec, "community_b"),
			CornerRadius:   getRecordFloat64(rec, "corner_radius"),
		})
	}
	return routes, cursor.Err()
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

// replaceEdgeRoutes 原子重建 ELK 边路由（ADR 0023 修订 R，取代旧 LayoutTrunk）。旧
// layout_version 的 LayoutEdgeRoute 整体清除后写入新版。折线扁平化为 [x0,y0,...]。
// route_key = source|target|class 作为 MERGE 主键，保证幂等。
func (c *Client) replaceEdgeRoutes(ctx context.Context, projectID, version string, result *layout.Result) error {
	if _, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (r:LayoutEdgeRoute {project_id: $projectId})
			DETACH DELETE r
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		_, err = cursor.Consume(ctx)
		return nil, err
	}); err != nil {
		return err
	}

	rows := make([]map[string]any, 0, len(result.EdgeRoutes))
	for ri := range result.EdgeRoutes {
		e := &result.EdgeRoutes[ri]
		pts := make([]float64, 0, len(e.Points)*2)
		for _, p := range e.Points {
			pts = append(pts, p[0], p[1])
		}
		rows = append(rows, map[string]any{
			"route_key":       e.SourceID + "\x00" + e.TargetID + "\x00" + e.SemanticClass,
			"source_id":       e.SourceID,
			"target_id":       e.TargetID,
			"semantic_class":  e.SemanticClass,
			"cross_community": e.CrossCommunity,
			"points":          pts,
			"source_port_x":   e.SourcePort[0],
			"source_port_y":   e.SourcePort[1],
			"target_port_x":   e.TargetPort[0],
			"target_port_y":   e.TargetPort[1],
			"arrow":           e.Arrow,
			"weight":          e.Weight,
			"community_a":     e.CommunityA,
			"community_b":     e.CommunityB,
			"corner_radius":   e.CornerRadius,
		})
	}
	if len(rows) == 0 {
		return nil
	}
	return c.writeBatches(ctx, `
		UNWIND $rows AS row
		MERGE (r:LayoutEdgeRoute {
			project_id: $projectId,
			layout_version: $version,
			route_key: row.route_key
		})
		SET r.source_id = row.source_id,
		    r.target_id = row.target_id,
		    r.semantic_class = row.semantic_class,
		    r.cross_community = row.cross_community,
		    r.points = row.points,
		    r.source_port_x = row.source_port_x,
		    r.source_port_y = row.source_port_y,
		    r.target_port_x = row.target_port_x,
		    r.target_port_y = row.target_port_y,
		    r.arrow = row.arrow,
		    r.weight = row.weight,
		    r.community_a = row.community_a,
		    r.community_b = row.community_b,
		    r.corner_radius = row.corner_radius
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

// packageFromFilePath 从文件路径推导包路径（目录名）。File 节点无 package 属性，
// 包归属由路径目录承载（pkg/api/graph/x.go → pkg/api/graph）；用于区标签算主导包。
func packageFromFilePath(file string) string {
	file = strings.TrimSpace(file)
	if file == "" {
		return ""
	}
	i := strings.LastIndexByte(file, '/')
	if i <= 0 {
		return ""
	}
	dir := file[:i]
	// 源码被解压到临时目录 /tmp/job-<id>/source/<pkg>，剥掉解压根前缀只留仓内包路径
	// （/tmp/job-x/source/pkg/api/graph → pkg/api/graph）。
	if idx := strings.Index(dir, "/source/"); idx >= 0 {
		dir = dir[idx+len("/source/"):]
	}
	return dir
}
