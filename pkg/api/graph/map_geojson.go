package graph

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"path"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// geojsonContentType 是 GeoJSON 的标准 MIME。
const geojsonContentType = "application/geo+json"

// 投影常数（ADR 0023 修订三 / M2）。世界坐标线性映射到经纬度小窗口（anvaka/map-of-github
// 做法）：较大轴恒占 targetSpanDeg 度，居中 (0,0)，x/y 同缩放保宽高比，Y 翻转（世界 Y 向下
// → lat 向上）。targetSpanDeg=20 → |lat|≤10°，Mercator 失真 sec(10°)=1.015 可忽略。
const (
	targetSpanDeg    = 20.0
	coordPrecision   = 1e7 // 经纬度保留 7 位小数（控 JSON 体积）
	defaultBuildingW = 220.0
	defaultBuildingH = 96.0
)

// GetMapGeoJSON 从已固化布局（Neo4j，M1 写盘）产出 GeoJSON FeatureCollection（lng/lat），
// 供前端 MapLibre 渲染（ADR 0023 修订三 / M2）。鉴权同 manifest/tiles（owner/public）。
// 只读固化几何，绝不重算布局。无地图返回 (nil, "", nil)（handler → 404）。
func (s *Service) GetMapGeoJSON(ctx context.Context, projectID, userID uuid.UUID) ([]byte, string, error) {
	project, err := s.loadAccessibleProject(ctx, projectID, userID)
	if err != nil {
		return nil, "", err
	}
	if s.mapGeoReader == nil {
		return nil, "", nil
	}
	pid := projectID.String()
	// 廉价取版本判缓存：派生确定性，版本不变即复用缓存 body（免每次重跑 3 个 Neo4j 读 + 派生）。
	version, err := s.mapGeoReader.LatestMapGeoVersion(ctx, pid)
	if err != nil {
		return nil, "", err
	}
	if version == "" {
		return nil, "", nil
	}
	analysisMeta, err := s.latestMapProjectAnalysisMeta(ctx, projectID)
	if err != nil {
		return nil, "", err
	}
	projectMeta := buildMapProjectMeta(project, analysisMeta, version)
	cacheVersion := mapGeoCacheVersion(version, project, analysisMeta)
	s.mapGeoMu.RLock()
	cached, ok := s.mapGeoCache[pid]
	s.mapGeoMu.RUnlock()
	if ok && cached.version == cacheVersion {
		return cached.body, version, nil
	}

	body, err := s.computeMapGeoJSON(ctx, pid, version, &projectMeta)
	if err != nil {
		return nil, "", err
	}
	if body == nil {
		return nil, "", nil
	}
	s.mapGeoMu.Lock()
	s.mapGeoCache[pid] = mapGeoEntry{version: cacheVersion, body: body}
	s.mapGeoMu.Unlock()
	return body, version, nil
}

// computeMapGeoJSON 缓存未命中时重算：读取 Map Geo facts 后做读时派生组装。
// 生产 Adapter 内部保留并行读取和非关键 facts 降级策略。
func (s *Service) computeMapGeoJSON(ctx context.Context, pid, version string, projectMeta *CardsUaProjectMeta) ([]byte, error) {
	facts, err := s.mapGeoFacts(ctx, pid)
	if err != nil {
		return nil, err
	}
	if facts.Layout == nil {
		return nil, nil
	}
	return buildMapGeoJSON(facts.Layout, version, facts.SymbolsByFile, facts.RelEdges, facts.Membership, projectMeta)
}

func (s *Service) mapGeoFacts(ctx context.Context, pid string) (query.MapGeoFacts, error) {
	if s.mapGeoReader == nil {
		return query.MapGeoFacts{}, nil
	}
	return s.mapGeoReader.ReadMapGeoFacts(ctx, pid)
}

// GetMapGeoJSONHandler GET /:id/graph/map/geojson
func (h *Handler) GetMapGeoJSONHandler(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}
	body, version, err := h.service.GetMapGeoJSON(c.Request.Context(), projectID, userID)
	if err != nil {
		writeMapError(c, err)
		return
	}
	if body == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Map not available; rebuild layout first"})
		return
	}
	// ETag 取自实际 body 内容（非 layoutVersion）：路网/楼排布/房间都是读时派生，改了输出但
	// 不动 layoutVersion——若 ETag 仍按 version，浏览器会用 304 复用旧 body 看到陈旧地图
	// （真实 bug：用户拉到 M2 期散摆+直线，因为缓存 body 的 version-ETag 没变）。body-hash 必随输出变。
	etag := mapBodyETag(body)
	if match := c.GetHeader("If-None-Match"); match != "" && match == etag {
		c.Status(http.StatusNotModified)
		return
	}
	c.Header("ETag", etag)
	c.Header("X-Layout-Version", version)
	c.Header("Cache-Control", "private, max-age=0, must-revalidate")
	c.Header("Vary", "Accept-Encoding")
	// gzip：GeoJSON 含房间/调用边后达 ~4.7MB，未压缩传输是首开慢的大头。客户端支持则压（~4-5×）。
	if strings.Contains(c.GetHeader("Accept-Encoding"), "gzip") {
		if gzBody, gerr := gzipBytes(body); gerr == nil {
			c.Header("Content-Encoding", "gzip")
			c.Data(http.StatusOK, geojsonContentType, gzBody)
			return
		}
	}
	c.Data(http.StatusOK, geojsonContentType, body)
}

// gzipBytes 用默认级压缩（GeoJSON 文本压缩比高，~4-5×）。
func gzipBytes(b []byte) ([]byte, error) {
	var buf bytes.Buffer
	w := gzip.NewWriter(&buf)
	if _, err := w.Write(b); err != nil {
		_ = w.Close()
		return nil, err
	}
	if err := w.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// ── GeoJSON 结构（最小 RFC 7946 子集）─────────────────────────────────────

type geoFeatureCollection struct {
	Type       string         `json:"type"`
	Bbox       []float64      `json:"bbox"`
	Properties map[string]any `json:"properties"`
	Features   []geoFeature   `json:"features"`
}

type geoFeature struct {
	Type       string         `json:"type"`
	ID         string         `json:"id"`
	Geometry   geoGeometry    `json:"geometry"`
	Properties map[string]any `json:"properties"`
}

type geoGeometry struct {
	Type        string `json:"type"`
	Coordinates any    `json:"coordinates"`
}

// projection 把世界坐标线性投影到经纬度（M2）。
type projection struct {
	cx, cy, scale float64
}

func (p projection) lng(x float64) float64 { return roundCoord((x - p.cx) * p.scale) }
func (p projection) lat(y float64) float64 { return roundCoord(-(y - p.cy) * p.scale) }
func (p projection) pt(x, y float64) []float64 {
	return []float64{p.lng(x), p.lat(y)}
}

// rectRing 投影一个世界矩形为闭合 Polygon 外环（5 点，首尾相接）。
func (p projection) rectRing(r layout.Rect) [][]float64 {
	x0, y0 := r.X, r.Y
	x1, y1 := r.Right(), r.Bottom()
	return [][]float64{
		p.pt(x0, y0), p.pt(x1, y0), p.pt(x1, y1), p.pt(x0, y1), p.pt(x0, y0),
	}
}

func roundCoord(v float64) float64 { return math.Round(v*coordPrecision) / coordPrecision }

// buildMapGeoJSON 把固化布局 Result 组装成 GeoJSON FeatureCollection（纯函数，可测）。
// 区 = Polygon（社区 bounds）+ 区标签 Point（左上角 tab 锚点）；楼 = Polygon（文件街区，
// 只取 level2）；边 = LineString（M1 直线）。世界坐标线性投影到经纬度小窗口。
func buildMapGeoJSON(result *layout.Result, version string, symbolsByFile map[string][]query.ProjectSymbol, relEdges []query.SymbolRelationEdge, membership map[string]string, projectMeta *CardsUaProjectMeta) ([]byte, error) {
	// 空间组织 = Louvain 社区（worker 力导向地基），不重排。territory 按包/文件画平滑色块（map_territory.go）。
	blockByFile := make(map[string]layout.FileBlock, len(result.Blocks))
	for _, b := range result.Blocks {
		blockByFile[b.FileID] = b
	}

	proj, world, ok := computeProjection(result)
	features := make([]geoFeature, 0, len(result.Communities)*2+len(result.Blocks)+len(result.EdgeRoutes))

	// 文件→包（PackageID 空则目录兜底）：territory/色块/标签全按包（用户拍板）。
	pkgOfFile := make(map[string]string, len(result.Nodes))
	pkgFileCount := map[string]int{}
	for _, n := range result.Nodes {
		if n.Level != layout.LevelFile || n.FileID == "" {
			continue
		}
		pkg := n.PackageID
		if pkg == "" {
			pkg = path.Dir(n.FileID)
		}
		if pkg == "" || pkg == "." {
			pkg = "(root)"
		}
		pkgOfFile[n.FileID] = pkg
		pkgFileCount[pkg]++
	}
	// 包配色（路标）：顶层目录 → 基色相（大区），包在族内色相微抖 + 黄金比明度散开（邻包可分、仍同族）。
	// 一次性算好全包→hex，district/building 同包同色。取代旧"无意义哈希调色板"（colorIndex）。
	allPkgs := make([]string, 0, len(pkgFileCount))
	for p := range pkgFileCount {
		allPkgs = append(allPkgs, p)
	}
	pkgColor := pkgColors(allPkgs)
	// 楼 = level2 文件，嵌套 treemap（社区→包→文件，同包聚拢）。territory 按**包**画（平滑有机色块，map_territory.go）。
	buildingRects := arrangeBuildings(result, blockByFile, pkgOfFile)
	territories := computeTerritories(buildingRects, pkgOfFile)
	fileRegions := buildFileRegions(buildingRects, territories.file)

	// 区 = **包**（territory 按包画）：每包一个 district 要素（MultiPolygon 含其所有岛屿），按包上色/标签，
	// 带 islandCount + spread（分散度 = 内聚性信号）。确定性按包名排序。点击高亮同包 = 点这一个要素即整包亮。
	districts := 0
	if ok {
		pkgs := make([]string, 0, len(territories.pkg))
		for pkg := range territories.pkg {
			pkgs = append(pkgs, pkg)
		}
		sort.Strings(pkgs)
		for _, pkg := range pkgs {
			rings := territories.pkg[pkg]
			if len(rings) == 0 {
				continue
			}
			color := pkgColor[pkg]
			label := shortPkgName(pkg)
			spread := roundCoord(packageSpread(pkg, buildingRects, pkgOfFile, world))
			// 每座岛 = 一个独立 district 要素（Polygon）+ 标签，带 islandId（点击差异化高亮：选中岛更亮、
			// 同包其它岛稍暗）。点任意岛即得 packageId + islandId。
			for ii, ring := range rings {
				islandID := pkg + "#" + strconv.Itoa(ii)
				smoothed := smoothRing(ring)
				coords := make([][]float64, 0, len(smoothed)+1)
				for _, p := range smoothed {
					coords = append(coords, proj.pt(p[0], p[1]))
				}
				if len(coords) > 0 {
					coords = append(coords, coords[0]) // 闭合环
				}
				districts++
				props := map[string]any{
					"kind":        "district",
					"packageId":   pkg,
					"communityId": pkg, // 兼容前端旧字段（现承载包 id）
					"islandId":    islandID,
					"label":       label,
					"color":       color, // 包色（顶层目录色系，前端 ['get','color']）
					"level":       int(layout.LevelCommunity),
					"fileCount":   pkgFileCount[pkg],
					"islandCount": len(rings),
					"spread":      spread,
				}
				features = append(features, geoFeature{
					Type:       "Feature",
					ID:         "district:" + islandID,
					Geometry:   geoGeometry{Type: "Polygon", Coordinates: [][][]float64{coords}},
					Properties: props,
				})
				// 标签锚点强制落岛内（凹形不跑出/不压邻块）；labelArea 供前端 sort-key（大岛优先、小岛碰撞剔除）。
				ip := ringInteriorPoint(ring)
				features = append(features, geoFeature{
					Type:     "Feature",
					ID:       "districtLabel:" + islandID,
					Geometry: geoGeometry{Type: "Point", Coordinates: proj.pt(ip[0], ip[1])},
					Properties: map[string]any{
						"kind":        "districtLabel",
						"packageId":   pkg,
						"communityId": pkg,
						"islandId":    islandID,
						"label":       label,
						"color":       color,
						"fileCount":   pkgFileCount[pkg],
						"islandCount": len(rings),
						"spread":      spread,
						"labelArea":   roundCoord(ringArea(ring)),
						// 该岛宽到能容下包名才显标签（防长名横跨多小色块）。岛大→0(任意 zoom 显)，岛小→需拉近。
						"minLabelZoom": labelMinZoom(ringWidthWorld(ring), len([]rune(label)), proj.scale),
					},
				})
			}
		}
	}

	// 楼 = level2 文件，画成**文件子色块（省）**：包国地盘内按文件再划平滑色块（territories.file），
	// 替掉方框。缺子色块（兜底）回退矩形。文件名标在子色块内部（kind=buildingLabel，每文件一点）。
	// FileRegion 是楼内符号布局与路由的唯一文件级几何事实源。
	buildings := make([]geoFeature, 0, len(result.Nodes))
	seenFile := map[string]bool{}
	for _, n := range result.Nodes {
		if n.Level != layout.LevelFile || n.FileID == "" || seenFile[n.FileID] {
			continue
		}
		seenFile[n.FileID] = true
		areaTier := blockByFile[n.FileID].AreaTier
		pkg := pkgOfFile[n.FileID]
		color := pkgColor[pkg]
		props := map[string]any{
			"kind":        "building",
			"fileId":      n.FileID,
			"name":        baseName(n.FileID),
			"packageId":   pkg,
			"communityId": n.CommunityID,
			"color":       color, // 文件按包上色（同国同色，省界靠描边分）
			"level":       int(layout.LevelFile),
			"areaTier":    areaTier,
		}
		region := fileRegions[n.FileID]
		frings := region.Rings
		var geom geoGeometry
		var labelPt []float64
		var labelW float64 // 标签所在岛/矩形的世界宽（算 minLabelZoom）
		if len(frings) > 0 {
			biggest, biggestA := frings[0], -1.0
			for _, ring := range frings {
				if a := ringArea(ring); a > biggestA {
					biggestA, biggest = a, ring
				}
			}
			geom = geoGeometry{Type: "MultiPolygon", Coordinates: ringsToMultiPolygon(frings, proj)}
			labelPt = proj.pt(region.LabelAnchor.x, region.LabelAnchor.y)
			labelW = ringWidthWorld(biggest)
		} else {
			rect, ok := buildingRects[n.FileID]
			if !ok {
				rect, areaTier = buildingRect(n, blockByFile[n.FileID])
				props["areaTier"] = areaTier
			}
			geom = geoGeometry{Type: "Polygon", Coordinates: [][][]float64{proj.rectRing(rect)}}
			labelPt = proj.pt(rect.CenterX(), rect.Y)
			labelW = rect.W
		}
		buildings = append(buildings, geoFeature{
			Type: "Feature", ID: "building:" + n.FileID, Geometry: geom, Properties: props,
		})
		// 文件名标签（落子色块内部）+ minLabelZoom（够宽才显，防文件名横跨多省）。
		fname := baseName(n.FileID)
		buildings = append(buildings, geoFeature{
			Type:     "Feature",
			ID:       "buildingLabel:" + n.FileID,
			Geometry: geoGeometry{Type: "Point", Coordinates: labelPt},
			Properties: map[string]any{
				"kind":         "buildingLabel",
				"fileId":       n.FileID,
				"name":         fname,
				"areaTier":     areaTier,
				"color":        color,
				"minLabelZoom": labelMinZoom(labelW, len([]rune(fname)), proj.scale),
			},
		})
	}
	sort.Slice(buildings, func(i, j int) bool { return buildings[i].ID < buildings[j].ID })
	features = append(features, buildings...)

	// 路由共享上下文（社区/文件骨架）：道路与函数调用边共用同一套走廊。
	rc := buildRouteCtx(result, fileRegions)

	// z3 楼内房间（A1）：每楼内按调用关系分层布局摆函数房间 + 楼内/跨文件调用箭头，深缩放 LOD 才显。
	rooms, roomCount := buildRooms(fileRegions, symbolsByFile, relEdges, membership, proj, rc)
	features = append(features, rooms...)

	// 路网（M3 三段式 + M3-B/B1 Gabriel 骨架走廊）：读时从固化几何 + 重排后楼位纯函数派生。
	roads, roadCounts := buildRoadNetwork(result, proj, fileRegions, rc)
	features = append(features, roads...)

	fc := geoFeatureCollection{
		Type: "FeatureCollection",
		Bbox: projectedBbox(proj, world),
		Properties: map[string]any{
			"layoutVersion": version,
			"targetSpanDeg": targetSpanDeg,
			"scale":         proj.scale,
			"world": map[string]any{
				"minX": world[0], "minY": world[1], "maxX": world[2], "maxY": world[3],
			},
			"counts": map[string]any{
				"districts": districts,
				"buildings": len(buildings),
				"rooms":     roomCount,
				"roads":     roadCounts.total(),
				"highways":  roadCounts.highway,
				"streets":   roadCounts.street,
				"locals":    roadCounts.local,
			},
		},
		Features: features,
	}
	if projectMeta != nil {
		fc.Properties["project"] = projectMeta
	}
	return json.Marshal(fc)
}

type mapProjectAnalysisMeta struct {
	Language    string
	CommitHash  string
	CompletedAt *time.Time
}

func (s *Service) latestMapProjectAnalysisMeta(ctx context.Context, projectID uuid.UUID) (mapProjectAnalysisMeta, error) {
	var job models.Job
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ? AND status = ?",
			projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST, created_at DESC").
		Limit(1).
		First(&job).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return mapProjectAnalysisMeta{}, nil
	}
	if err != nil {
		return mapProjectAnalysisMeta{}, err
	}
	return mapProjectAnalysisMeta{
		Language:    strings.TrimSpace(job.Language),
		CommitHash:  strings.TrimSpace(job.CommitHash),
		CompletedAt: job.CompletedAt,
	}, nil
}

func buildMapProjectMeta(project *models.Project, analysis mapProjectAnalysisMeta, layoutVersion string) CardsUaProjectMeta {
	name := "Code graph"
	description := "Map GeoJSON read model derived from the Neo4j layout."
	languages := make([]string, 0, 2)
	if project != nil {
		if value := strings.TrimSpace(project.Name); value != "" {
			name = value
		}
		if value := strings.TrimSpace(project.Description); value != "" {
			description = value
		}
		languages = appendCleanLanguage(languages, project.Language)
	}
	languages = appendCleanLanguage(languages, analysis.Language)

	analyzedAt := strings.TrimSpace(layoutVersion)
	if analysis.CompletedAt != nil && !analysis.CompletedAt.IsZero() {
		analyzedAt = analysis.CompletedAt.UTC().Format(time.RFC3339Nano)
	}
	gitCommitHash := strings.TrimSpace(analysis.CommitHash)
	if gitCommitHash == "" {
		gitCommitHash = strings.TrimSpace(layoutVersion)
	}
	return CardsUaProjectMeta{
		Name:          name,
		Languages:     languages,
		Frameworks:    []string{},
		Description:   description,
		AnalyzedAt:    analyzedAt,
		GitCommitHash: gitCommitHash,
	}
}

func appendCleanLanguage(languages []string, value string) []string {
	cleaned := strings.ToLower(strings.TrimSpace(value))
	if cleaned == "" {
		return languages
	}
	for _, existing := range languages {
		if existing == cleaned {
			return languages
		}
	}
	return append(languages, cleaned)
}

func mapGeoCacheVersion(layoutVersion string, project *models.Project, analysis mapProjectAnalysisMeta) string {
	projectUpdatedAt := ""
	if project != nil && !project.UpdatedAt.IsZero() {
		projectUpdatedAt = project.UpdatedAt.UTC().Format(time.RFC3339Nano)
	}
	analysisCompletedAt := ""
	if analysis.CompletedAt != nil && !analysis.CompletedAt.IsZero() {
		analysisCompletedAt = analysis.CompletedAt.UTC().Format(time.RFC3339Nano)
	}
	return strings.Join([]string{
		strings.TrimSpace(layoutVersion),
		projectUpdatedAt,
		strings.ToLower(strings.TrimSpace(analysis.Language)),
		strings.TrimSpace(analysis.CommitHash),
		analysisCompletedAt,
	}, "\x1f")
}

// computeProjection 求世界 bbox（社区 bounds ∪ 街区 ∪ 边点）并据此求投影参数。
// 返回 (proj, [minX,minY,maxX,maxY], ok)；ok=false 表示无可投影几何（空地图）。
func computeProjection(result *layout.Result) (projection, [4]float64, bool) {
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	expand := func(x, y float64) {
		if x < minX {
			minX = x
		}
		if y < minY {
			minY = y
		}
		if x > maxX {
			maxX = x
		}
		if y > maxY {
			maxY = y
		}
	}
	// 只按 Communities bounds 求 bbox（社区 tile 整个世界 = 全图范围）。
	// 不混固化 Blocks/Nodes/EdgeRoutes 的旧力导坐标（包模式下已废，会污染投影）。
	for _, c := range result.Communities {
		if c.Bounds.W <= 0 || c.Bounds.H <= 0 {
			continue
		}
		expand(c.Bounds.X, c.Bounds.Y)
		expand(c.Bounds.Right(), c.Bounds.Bottom())
	}
	if math.IsInf(minX, 1) || maxX <= minX || maxY <= minY {
		// 退化：无有效几何或零面积，给单位投影避免除零。
		return projection{cx: 0, cy: 0, scale: 1}, [4]float64{0, 0, 0, 0}, false
	}
	w := maxX - minX
	h := maxY - minY
	span := math.Max(w, h)
	scale := targetSpanDeg / span
	return projection{
		cx:    (minX + maxX) / 2,
		cy:    (minY + maxY) / 2,
		scale: scale,
	}, [4]float64{minX, minY, maxX, maxY}, true
}

// projectedBbox 返回投影后世界范围 [minLng,minLat,maxLng,maxLat]（GeoJSON bbox，前端 fitBounds）。
func projectedBbox(p projection, world [4]float64) []float64 {
	// Y 翻转：世界 minY → maxLat、maxY → minLat。
	lngA, lngB := p.lng(world[0]), p.lng(world[2])
	latA, latB := p.lat(world[3]), p.lat(world[1])
	return []float64{math.Min(lngA, lngB), math.Min(latA, latB), math.Max(lngA, lngB), math.Max(latA, latB)}
}

// buildingRect 取文件街区矩形：优先固化 block（block_w/h>0），缺失则以楼点为中心造统一卡片。
func buildingRect(n layout.PositionedNode, b layout.FileBlock) (layout.Rect, int) {
	if b.Rect.W > 0 && b.Rect.H > 0 {
		return b.Rect, b.AreaTier
	}
	return layout.Rect{
		X: n.X - defaultBuildingW/2,
		Y: n.Y - defaultBuildingH/2,
		W: defaultBuildingW,
		H: defaultBuildingH,
	}, 0
}

// dominantPackage 取出现次数最多的包（tie 取字典序最小）；空则返回 ""。
func dominantPackage(counts map[string]int) string {
	best := ""
	bestN := -1
	for pkg, n := range counts {
		if n > bestN || (n == bestN && pkg < best) {
			best = pkg
			bestN = n
		}
	}
	return best
}

// familyHues 是顶层目录"大区"基色相（HSL 色相度，0..360）。精选、彼此远离、鲜明耐看。
// 数量 > 本仓库顶层目录数（9），目录多于此则环绕复用（极少见）。相邻索引≠相邻色相（刻意打散），
// 故按名字排序的相邻目录也得醒目区分色。
var familyHues = []float64{215, 145, 30, 270, 190, 345, 95, 45, 245, 320, 170, 5}

// topDir 取包路径首段（顶层目录 = 配色"大区"）。根/空 → "(root)"。
func topDir(pkg string) string {
	pkg = strings.Trim(pkg, "/")
	if pkg == "" || pkg == "." || pkg == "(root)" {
		return "(root)"
	}
	if i := strings.IndexByte(pkg, '/'); i >= 0 {
		return pkg[:i]
	}
	return pkg
}

// pkgColors 给每个包算一个鲜明 hex 色，编码目录层级（路标 + 可分性）：
//
//	顶层目录 → 基色相（同目录同族 → 一眼认出"大区"，如 pkg=蓝、cmd=橙）；
//	包在族内 → 色相微抖（±band/2）+ 黄金比明度散开 → 同族邻包仍可分、整体同色调。
//
// 大目录（本仓库 pkg=73% 包）拿最显眼的基色相（按包数降序分配），是诚实呈现"代码极度集中在 pkg/*"。
// 确定性：目录按 (包数降序, 名字) 排序，包按名字排序。饱和度固定 → 平整地图观感（描边鲜、填充淡 tint）。
func pkgColors(pkgs []string) map[string]string {
	byTop := map[string][]string{}
	for _, p := range pkgs {
		t := topDir(p)
		byTop[t] = append(byTop[t], p)
	}
	tops := make([]string, 0, len(byTop))
	for t := range byTop {
		tops = append(tops, t)
	}
	// 大目录优先拿靠前的基色相（pkg→蓝），确定性 tie-break 名字。
	sort.Slice(tops, func(i, j int) bool {
		ni, nj := len(byTop[tops[i]]), len(byTop[tops[j]])
		if ni != nj {
			return ni > nj
		}
		return tops[i] < tops[j]
	})
	const band = 42.0 // 族内色相带宽（度）：同目录包散在 base±band/2 内 → 仍是一族，但邻包可分
	out := make(map[string]string, len(pkgs))
	for ti, t := range tops {
		base := familyHues[ti%len(familyHues)]
		members := byTop[t]
		sort.Strings(members)
		m := len(members)
		for j, p := range members {
			frac := 0.5
			if m > 1 {
				frac = float64(j) / float64(m-1)
			}
			hue := base + (frac-0.5)*band
			// 黄金比低差异序列散明度：按排序序相邻的包也拿到拉开的明度（叠加色相抖动 → 局部更易分）。
			li := math.Mod(float64(j)*0.6180339887498949, 1.0)
			light := 0.44 + li*0.20 // 0.44..0.64
			out[p] = hslHex(hue, 0.62, light)
		}
	}
	return out
}

// hslHex 把 HSL（h 度、s/l ∈ [0,1]）转成 "#rrggbb"。
func hslHex(h, s, l float64) string {
	h = math.Mod(math.Mod(h, 360)+360, 360)
	c := (1 - math.Abs(2*l-1)) * s
	x := c * (1 - math.Abs(math.Mod(h/60, 2)-1))
	mm := l - c/2
	var r, g, b float64
	switch {
	case h < 60:
		r, g, b = c, x, 0
	case h < 120:
		r, g, b = x, c, 0
	case h < 180:
		r, g, b = 0, c, x
	case h < 240:
		r, g, b = 0, x, c
	case h < 300:
		r, g, b = x, 0, c
	default:
		r, g, b = c, 0, x
	}
	to := func(v float64) int {
		n := int(math.Round((v + mm) * 255))
		if n < 0 {
			n = 0
		}
		if n > 255 {
			n = 255
		}
		return n
	}
	return fmt.Sprintf("#%02x%02x%02x", to(r), to(g), to(b))
}

// baseName 取文件路径末段（楼标题 = 文件名）。
func baseName(p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return ""
	}
	return path.Base(p)
}

// ── 路网派生（M3 / ADR 0023 修订一：三段式 街道—匝道—干道；M3-B：Gabriel 骨架走廊）──
// 读时从固化几何（社区 Bounds + M1 直线边）纯函数派生分级路网：
//   骨架 backbone：社区中心的 Gabriel 邻接图（平面、无交叉、含 EMST 故连通），是路网地基；
//   干道 highway：承载流量的骨架边（gate→gate），流量=途经它的所有跨区流之和（中央走廊→粗→高速分级）；
//   街道 street：跨社区 file 边沿骨架最短路走廊路由（源楼→沿途各区闸点→目标楼），复用骨架边=bundling；
//   小路 local：社区内 file 边（或社区缺失/不可达兜底），源楼→目标楼直线，最深 LOD 才显。
// 走廊路由解决「干道直线穿城」：骨架是平面图，边只连相邻区，路径走区间空隙不犁过第三区。
// 不改 Neo4j/worker：地基坐标已 M1 固化，道路是其确定性派生（read 时算与固化算同果）。

type roadCounts struct{ highway, street, local int }

func (rc roadCounts) total() int { return rc.highway + rc.street + rc.local }

// routeCtx 是路由共享上下文（社区骨架 + 每社区文件骨架 + 文件→社区），供道路与函数调用边
// 共用同一套走廊（避免各建一套、便于跨文件调用边沿既有走廊路由）。
type routeCtx struct {
	commBB     *backbone
	fileBB     map[string]*backbone
	commByFile map[string]string
}

func buildRouteCtx(result *layout.Result, fileRegions map[string]FileRegion) *routeCtx {
	commByFile := make(map[string]string, len(result.Nodes))
	for _, n := range result.Nodes {
		if n.Level == layout.LevelFile && n.FileID != "" {
			commByFile[n.FileID] = n.CommunityID
		}
	}
	return &routeCtx{
		commBB:     buildBackbone(result),
		fileBB:     buildFileBackbones(fileRegions, commByFile),
		commByFile: commByFile,
	}
}

func buildRoadNetwork(result *layout.Result, proj projection, fileRegions map[string]FileRegion, rc *routeCtx) ([]geoFeature, roadCounts) {
	var counts roadCounts

	commBB := rc.commBB
	commByFile := rc.commByFile
	fileBB := rc.fileBB
	// 路端点 = 重排后楼中心（与 building 几何一致）。
	endpoint := func(fileID string, fallback [2]float64) [2]float64 {
		if r, ok := fileRegions[fileID]; ok {
			return [2]float64{r.VisualCenter.x, r.VisualCenter.y}
		}
		return fallback
	}

	// 跨社区流量聚合到社区对（按 backbone 索引，无序 a<b）→ 沿干道骨架累加流量。
	pairWeight := map[[2]int]int{}
	for i := range result.EdgeRoutes {
		e := &result.EdgeRoutes[i]
		ai, ok1 := commBB.idx[commByFile[e.SourceID]]
		bi, ok2 := commBB.idx[commByFile[e.TargetID]]
		if !ok1 || !ok2 || ai == bi {
			continue
		}
		if bi < ai {
			ai, bi = bi, ai
		}
		w := e.Weight
		if w <= 0 {
			w = 1
		}
		pairWeight[[2]int{ai, bi}] += w
	}
	edgeFlow := map[[2]int]int{} // 骨架边累加流量（u<v）
	for _, pk := range sortedPairKeys(pairWeight) {
		path := commBB.pathDirected(pk[0], pk[1])
		if len(path) < 2 {
			continue
		}
		w := pairWeight[pk]
		for i := 0; i+1 < len(path); i++ {
			u, v := path[i], path[i+1]
			if v < u {
				u, v = v, u
			}
			edgeFlow[[2]int{u, v}] += w
		}
	}

	features := make([]geoFeature, 0, len(result.EdgeRoutes)+len(edgeFlow))

	// 干道 = 承载流量的骨架边（gate→gate，确定性按 (u,v) 排序）。
	for _, k := range sortedPairKeys(edgeFlow) {
		u, v := k[0], k[1]
		gu, gv := commBB.gate(u, v), commBB.gate(v, u)
		flow := edgeFlow[k]
		counts.highway++
		features = append(features, geoFeature{
			Type: "Feature",
			ID:   "highway:" + commBB.ids[u] + "|" + commBB.ids[v],
			Geometry: geoGeometry{Type: "LineString", Coordinates: [][]float64{
				proj.pt(gu[0], gu[1]), proj.pt(gv[0], gv[1]),
			}},
			Properties: map[string]any{
				"kind":       "edge",
				"roadClass":  "highway",
				"weight":     flow,
				"widthTier":  weightTier(flow),
				"communityA": commBB.ids[u],
				"communityB": commBB.ids[v],
			},
		})
	}

	// 街道（跨社区，沿干道骨架走廊）/ 小路（社区内，沿文件骨架走廊；缺骨架则直线兜底）。
	for i := range result.EdgeRoutes {
		e := &result.EdgeRoutes[i]
		if len(e.Points) < 2 {
			continue
		}
		src := endpoint(e.SourceID, e.Points[0])
		dst := endpoint(e.TargetID, e.Points[len(e.Points)-1])
		sc, dc := commByFile[e.SourceID], commByFile[e.TargetID]

		var pts [][2]float64
		roadClass := "local"
		if sc != "" && dc != "" && sc != dc {
			// 跨社区街道：沿干道骨架 src社区→dst社区 走廊。
			if si, ok1 := commBB.idx[sc]; ok1 {
				if di, ok2 := commBB.idx[dc]; ok2 {
					if path := commBB.pathDirected(si, di); len(path) >= 2 {
						pts = routeAlongBackbone(commBB, path, src, dst)
						roadClass = "street"
						counts.street++
					}
				}
			}
		} else if sc != "" && sc == dc {
			// 社区内小路：沿该社区文件骨架走廊。
			if fb := fileBB[sc]; fb != nil {
				if si, ok1 := fb.idx[e.SourceID]; ok1 {
					if di, ok2 := fb.idx[e.TargetID]; ok2 && si != di {
						if path := fb.pathDirected(si, di); len(path) >= 2 {
							pts = routeAlongBackbone(fb, path, src, dst)
							counts.local++
						}
					}
				}
			}
		}
		if pts == nil {
			pts = [][2]float64{src, dst}
			counts.local++
		}
		coords := make([][]float64, 0, len(pts))
		for _, p := range pts {
			coords = append(coords, proj.pt(p[0], p[1]))
		}
		features = append(features, geoFeature{
			Type:     "Feature",
			ID:       roadClass + ":" + e.SourceID + "|" + e.TargetID + "|" + e.SemanticClass,
			Geometry: geoGeometry{Type: "LineString", Coordinates: coords},
			Properties: map[string]any{
				"kind":           "edge",
				"roadClass":      roadClass,
				"semanticClass":  e.SemanticClass,
				"crossCommunity": e.CrossCommunity,
				"weight":         e.Weight,
				"source":         e.SourceID,
				"target":         e.TargetID,
				"arrow":          e.Arrow,
			},
		})
	}
	return features, counts
}

// routeAlongBackbone 把 src→dst 沿 backbone 路径 path（节点索引序，须 src 端起）织成折线：
// 源点 → 沿途各边两闸点 → 目标点。同路径的边段共用 → bundling。
func routeAlongBackbone(bb *backbone, path []int, srcPt, dstPt [2]float64) [][2]float64 {
	pts := make([][2]float64, 0, 2+2*(len(path)-1))
	pts = append(pts, srcPt)
	for j := 0; j+1 < len(path); j++ {
		pts = append(pts, bb.gate(path[j], path[j+1]), bb.gate(path[j+1], path[j]))
	}
	pts = append(pts, dstPt)
	return pts
}

// sortedPairKeys 把 map[[2]int] 的键按 (a,b) 字典序排序（路网派生确定性）。
func sortedPairKeys[V any](m map[[2]int]V) [][2]int {
	keys := make([][2]int, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if keys[i][0] != keys[j][0] {
			return keys[i][0] < keys[j][0]
		}
		return keys[i][1] < keys[j][1]
	})
	return keys
}

// backbone 是一组矩形中心的 Gabriel 邻接图（平面、连通），路网走廊路由的地基。
// 社区级（跨包干道）与文件级（包内小路）共用——全图自相似（fractal）。
type backbone struct {
	ids      []string
	idx      map[string]int
	center   [][2]float64
	bounds   []layout.Rect
	adj      [][]int
	predMemo map[int][]int // dijkstra pred 缓存（按 src）
	gateFunc func(from, to int) [2]float64
}

// newBackbone 用给定中心点集合建 Gabriel 图：边 (i,j) ⟺ 无第三点落在以 ij 为直径的闭圆内。
// Gabriel 图是平面图（边不交叉）且含欧氏 MST（故连通），O(n³)。ids/centers/bounds 同序。
func newBackbone(ids []string, centers [][2]float64, bounds []layout.Rect) *backbone {
	n := len(ids)
	bb := &backbone{
		ids: ids, idx: make(map[string]int, n),
		center: centers, bounds: bounds,
		adj: make([][]int, n), predMemo: map[int][]int{},
	}
	for i, id := range ids {
		bb.idx[id] = i
	}
	for i := 0; i < n; i++ {
		for j := i + 1; j < n; j++ {
			dij := bb.dist2(i, j)
			gabriel := true
			for k := 0; k < n; k++ {
				if k == i || k == j {
					continue
				}
				if bb.dist2(i, k)+bb.dist2(j, k) < dij {
					gabriel = false
					break
				}
			}
			if gabriel {
				bb.adj[i] = append(bb.adj[i], j)
				bb.adj[j] = append(bb.adj[j], i)
			}
		}
	}
	for i := range bb.adj {
		sort.Ints(bb.adj[i])
	}
	return bb
}

// rectsToBackbone 把 (id, rect) 列表（按 id 排序）建成骨架（中心=rect 中心）。
func rectsToBackbone(ids []string, rects []layout.Rect) *backbone {
	centers := make([][2]float64, len(ids))
	for i, r := range rects {
		centers[i] = [2]float64{r.CenterX(), r.CenterY()}
	}
	return newBackbone(ids, centers, rects)
}

func regionsToBackbone(ids []string, regions []FileRegion) *backbone {
	centers := make([][2]float64, len(ids))
	bounds := make([]layout.Rect, len(ids))
	for i, r := range regions {
		centers[i] = [2]float64{r.VisualCenter.x, r.VisualCenter.y}
		bounds[i] = r.BBox
	}
	bb := newBackbone(ids, centers, bounds)
	bb.gateFunc = func(from, to int) [2]float64 {
		p := regions[from].BoundaryExit(
			point2{x: bb.center[from][0], y: bb.center[from][1]},
			point2{x: bb.center[to][0], y: bb.center[to][1]},
		)
		return [2]float64{p.x, p.y}
	}
	return bb
}

func pointsToBackbone(ids []string, centers [][2]float64) *backbone {
	bounds := make([]layout.Rect, len(centers))
	for i, c := range centers {
		bounds[i] = layout.Rect{X: c[0] - 0.5, Y: c[1] - 0.5, W: 1, H: 1}
	}
	bb := newBackbone(ids, centers, bounds)
	bb.gateFunc = func(from, to int) [2]float64 {
		return bb.center[from]
	}
	return bb
}

// buildBackbone 用社区 bounds 建社区级骨架（M3-B 跨包干道路网地基）。
func buildBackbone(result *layout.Result) *backbone {
	type cc struct {
		id string
		r  layout.Rect
	}
	cs := make([]cc, 0, len(result.Communities))
	for _, com := range result.Communities {
		if com.Bounds.W > 0 && com.Bounds.H > 0 {
			cs = append(cs, cc{com.ID, com.Bounds})
		}
	}
	sort.Slice(cs, func(i, j int) bool { return cs[i].id < cs[j].id })
	ids := make([]string, len(cs))
	rects := make([]layout.Rect, len(cs))
	for i, x := range cs {
		ids[i], rects[i] = x.id, x.r
	}
	return rectsToBackbone(ids, rects)
}

// buildFileBackbones 每社区用其文件地块建一套文件级骨架（B1 包内递归走廊地基）。
// 单文件社区无包内路网（跳过）。
func buildFileBackbones(fileRegions map[string]FileRegion, commByFile map[string]string) map[string]*backbone {
	type fr struct {
		id     string
		region FileRegion
	}
	byComm := map[string][]fr{}
	for fileID, region := range fileRegions {
		if region.Area <= 0 {
			continue
		}
		c := commByFile[fileID]
		if c == "" {
			continue
		}
		byComm[c] = append(byComm[c], fr{fileID, region})
	}
	out := make(map[string]*backbone, len(byComm))
	for c, files := range byComm {
		if len(files) < 2 {
			continue
		}
		sort.Slice(files, func(i, j int) bool { return files[i].id < files[j].id })
		ids := make([]string, len(files))
		regions := make([]FileRegion, len(files))
		for i, f := range files {
			ids[i], regions[i] = f.id, f.region
		}
		out[c] = regionsToBackbone(ids, regions)
	}
	return out
}

func (bb *backbone) dist2(a, b int) float64 {
	dx := bb.center[a][0] - bb.center[b][0]
	dy := bb.center[a][1] - bb.center[b][1]
	return dx*dx + dy*dy
}

// gate(from,to)：from 区中心朝 to 区中心方向、from 区边界出口点（匝道接驳点）。
func (bb *backbone) gate(from, to int) [2]float64 {
	if bb.gateFunc != nil {
		return bb.gateFunc(from, to)
	}
	return rectExit(bb.center[from][0], bb.center[from][1], bb.center[to][0], bb.center[to][1], bb.bounds[from])
}

// dijkstra 单源最短路（边权=中心欧氏距），O(V²)，确定性（同距取最小索引）。返回 pred 数组。
func (bb *backbone) dijkstra(src int) []int {
	n := len(bb.ids)
	pred := make([]int, n)
	if src < 0 || src >= n {
		return pred
	}
	dist := make([]float64, n)
	vis := make([]bool, n)
	for i := range dist {
		dist[i] = math.Inf(1)
		pred[i] = -1
	}
	dist[src] = 0
	for c := 0; c < n; c++ {
		u, best := -1, math.Inf(1)
		for i := 0; i < n; i++ {
			if !vis[i] && dist[i] < best {
				best, u = dist[i], i
			}
		}
		if u == -1 {
			break
		}
		vis[u] = true
		for _, v := range bb.adj[u] {
			if nd := dist[u] + math.Sqrt(bb.dist2(u, v)); nd < dist[v] {
				dist[v], pred[v] = nd, u
			}
		}
	}
	return pred
}

// reconstruct 由 pred 数组回溯 src→dst 路径（节点索引序）；不可达返回 nil。
func (bb *backbone) reconstruct(pred []int, src, dst int) []int {
	if dst < 0 || dst >= len(pred) || (dst != src && pred[dst] == -1) {
		return nil
	}
	path := []int{}
	for at := dst; at != -1; at = pred[at] {
		path = append(path, at)
		if at == src {
			break
		}
	}
	for l, r := 0, len(path)-1; l < r; l, r = l+1, r-1 {
		path[l], path[r] = path[r], path[l]
	}
	if len(path) == 0 || path[0] != src {
		return nil
	}
	return path
}

// pathDirected 求 src→dst 最短路（节点索引序，src 端起）；不可达 nil。按 src 缓存 dijkstra。
func (bb *backbone) pathDirected(src, dst int) []int {
	pred, ok := bb.predMemo[src]
	if !ok {
		pred = bb.dijkstra(src)
		bb.predMemo[src] = pred
	}
	return bb.reconstruct(pred, src, dst)
}

// rectExit 求从矩形内部点 (cx,cy) 朝 (tx,ty) 方向射出、与矩形边界的出口点（slab 法取首个
// 出界轴）。(cx,cy) 须在 r 内；方向为零或退化时回退中心。
func rectExit(cx, cy, tx, ty float64, r layout.Rect) [2]float64 {
	dx, dy := tx-cx, ty-cy
	if dx == 0 && dy == 0 {
		return [2]float64{cx, cy}
	}
	tHit := math.Inf(1)
	if dx > 0 {
		tHit = math.Min(tHit, (r.Right()-cx)/dx)
	} else if dx < 0 {
		tHit = math.Min(tHit, (r.X-cx)/dx)
	}
	if dy > 0 {
		tHit = math.Min(tHit, (r.Bottom()-cy)/dy)
	} else if dy < 0 {
		tHit = math.Min(tHit, (r.Y-cy)/dy)
	}
	if math.IsInf(tHit, 1) || tHit < 0 {
		return [2]float64{cx, cy}
	}
	return [2]float64{cx + tHit*dx, cy + tHit*dy}
}

// weightTier 把干道流量量化到 1..6 档（对数尺度，项目无关；前端据此分线宽）。
func weightTier(w int) int {
	if w <= 1 {
		return 1
	}
	t := 1 + int(math.Floor(math.Log2(float64(w))))
	if t < 1 {
		t = 1
	}
	if t > 6 {
		t = 6
	}
	return t
}

// ── 包内楼排布（读时 squarified treemap）─────────────────────────────────────
// 把各区文件楼按面积∝AreaTier(代表函数数)的 treemap 摆进该区固化 bounds，楼间留 pad=街道
// （城市街区、非砖墙）。区宏观位置仍取固化(有机)，只重排区内 → 不改 schema/不重跑 worker。
// 形态锁定后 Phase 2 下沉 layout 包按真实 LOC 固化（见 03-design-layoutdeepen）。

const (
	districtInset = 56.0 // 区边到楼块的留白（世界单位）
	packageSubPad = 72.0 // 社区内"包"子块间留白（同包文件聚拢成块、包间留缝 → territory 按包成岛；收窄=岛更饱满、仍留一点透气）
	streetPad     = 44.0 // 楼块间留白 = 街道
	buildingWall  = 7.0  // 楼墙内缩（房间不贴楼边）
	roomPad       = 5.0  // 房间间留白 = 走廊

	symbolSafetyReferenceZoom      = 8.0
	symbolSafetyMaxZoom            = 22.0
	symbolIconCanvasPx             = 64.0
	symbolIconPixelRatio           = 2.0
	symbolIconCircleDiameterRatio  = 0.84
	symbolIconMinSize              = 0.8
	symbolIconMaxSize              = 2.4
	symbolIconRampZoomSpan         = 5.0
	symbolBoundaryClearanceFactor  = 2.5
	symbolNeighborSpacingFactor    = 1.15
	symbolNeighborSpacingPaddingPx = 4.0
	symbolMinZoomRoundingPrecision = 100.0
)

func symbolCircleDiameterPxAtZoom(z float64) float64 {
	iconSize := symbolIconMinSize + (z-symbolSafetyReferenceZoom)*(symbolIconMaxSize-symbolIconMinSize)/symbolIconRampZoomSpan
	iconSize = clampFloat(iconSize, symbolIconMinSize, symbolIconMaxSize)
	return symbolIconCanvasPx * symbolIconCircleDiameterRatio / symbolIconPixelRatio * iconSize
}

func symbolBoundaryClearancePxAtZoom(z float64) float64 {
	return symbolCircleDiameterPxAtZoom(z) * symbolBoundaryClearanceFactor
}

func symbolNeighborSpacingPxAtZoom(z float64) float64 {
	return symbolCircleDiameterPxAtZoom(z)*symbolNeighborSpacingFactor + symbolNeighborSpacingPaddingPx
}

func pixelsToWorldAtZoom(px float64, proj projection, z float64) float64 {
	if px <= 0 || proj.scale <= 0 || math.IsNaN(px) || math.IsInf(px, 0) {
		return 0
	}
	return px * 360.0 / (proj.scale * 512.0 * math.Pow(2, z))
}

func worldToPixelsAtZoom(world float64, proj projection, z float64) float64 {
	if world <= 0 || proj.scale <= 0 || math.IsNaN(world) || math.IsInf(world, 0) {
		return 0
	}
	return world * proj.scale * 512.0 * math.Pow(2, z) / 360.0
}

func symbolBoundaryClearanceWorld(proj projection) float64 {
	return pixelsToWorldAtZoom(symbolBoundaryClearancePxAtZoom(symbolSafetyReferenceZoom), proj, symbolSafetyReferenceZoom)
}

func symbolMinZoomForBoundaryClearance(proj projection, boundaryWorld float64) float64 {
	if boundaryWorld <= 0 || proj.scale <= 0 || math.IsNaN(boundaryWorld) || math.IsInf(boundaryWorld, 0) {
		return symbolSafetyMaxZoom
	}
	lo, hi := symbolSafetyReferenceZoom, symbolSafetyMaxZoom
	if worldToPixelsAtZoom(boundaryWorld, proj, lo) >= symbolBoundaryClearancePxAtZoom(lo) {
		return lo
	}
	if worldToPixelsAtZoom(boundaryWorld, proj, hi) < symbolBoundaryClearancePxAtZoom(hi) {
		return hi
	}
	for i := 0; i < 32; i++ {
		mid := (lo + hi) / 2
		if worldToPixelsAtZoom(boundaryWorld, proj, mid) >= symbolBoundaryClearancePxAtZoom(mid) {
			hi = mid
		} else {
			lo = mid
		}
	}
	return math.Ceil(hi*symbolMinZoomRoundingPrecision) / symbolMinZoomRoundingPrecision
}

func symbolRevealZoomForNeighborSpacing(proj projection, spacingWorld float64) float64 {
	if math.IsInf(spacingWorld, 1) {
		return symbolSafetyReferenceZoom
	}
	if spacingWorld <= 0 || proj.scale <= 0 || math.IsNaN(spacingWorld) || math.IsInf(spacingWorld, 0) {
		return symbolSafetyMaxZoom
	}
	lo, hi := symbolSafetyReferenceZoom, symbolSafetyMaxZoom
	if worldToPixelsAtZoom(spacingWorld, proj, lo) >= symbolNeighborSpacingPxAtZoom(lo) {
		return lo
	}
	if worldToPixelsAtZoom(spacingWorld, proj, hi) < symbolNeighborSpacingPxAtZoom(hi) {
		return hi
	}
	for i := 0; i < 32; i++ {
		mid := (lo + hi) / 2
		if worldToPixelsAtZoom(spacingWorld, proj, mid) >= symbolNeighborSpacingPxAtZoom(mid) {
			hi = mid
		} else {
			lo = mid
		}
	}
	return math.Ceil(hi*symbolMinZoomRoundingPrecision) / symbolMinZoomRoundingPrecision
}

// buildRooms 楼内函数房间（A1 + 关系）：每楼内按调用关系分层布局（layeredLayout，流向 + 留走线道）
// 摆函数房间，楼内函数调用边走正交箭头。房间键 = 符号 id（与调用边端点对齐）。深缩放 LOD 才渲染。
// 返回 (features, 房间数)。
// relE 是 buildRooms 内部用的关系边：端点符号 id + 关系类型（CALLS/RETURNS/IMPLEMENTS/EMBEDS）。
type relE struct {
	src, dst, rel string
}

func buildRooms(fileRegions map[string]FileRegion, symbolsByFile map[string][]query.ProjectSymbol, relEdges []query.SymbolRelationEdge, membership map[string]string, proj projection, rc *routeCtx) ([]geoFeature, int) {
	if len(symbolsByFile) == 0 {
		return nil, 0
	}
	// 符号 → 文件（按 file 分组关系边）。
	fileOfSym := make(map[string]string)
	for f := range symbolsByFile {
		for i := range symbolsByFile[f] {
			fileOfSym[symbolsByFile[f][i].ID] = f
		}
	}
	// 关系边分流：同文件 → 楼内（正交箭头）；跨文件 → 沿既有走廊路由。每条带 relType（CALLS/RETURNS/
	// IMPLEMENTS/EMBEDS）供前端分色——点任一节点都有邻域可看（叶子函数无调用，仍有返回/实现等关系）。
	intraEdges := map[string][]relE{}
	crossEdges := make([]relE, 0)
	degreeBySymbol := map[string]int{}
	seenRelForDegree := map[string]bool{}
	for _, e := range relEdges {
		sf, df := fileOfSym[e.Source], fileOfSym[e.Target]
		if sf == "" || df == "" {
			continue
		}
		degreeKey := e.Source + "\x00" + e.Target + "\x00" + e.Type
		if !seenRelForDegree[degreeKey] {
			seenRelForDegree[degreeKey] = true
			degreeBySymbol[e.Source]++
			degreeBySymbol[e.Target]++
		}
		if sf == df {
			intraEdges[sf] = append(intraEdges[sf], relE{e.Source, e.Target, e.Type})
		} else {
			crossEdges = append(crossEdges, relE{e.Source, e.Target, e.Type})
		}
	}

	files := make([]string, 0, len(symbolsByFile))
	for f := range symbolsByFile {
		if _, ok := fileRegions[f]; ok {
			files = append(files, f)
		}
	}
	sort.Strings(files)

	feats := make([]geoFeature, 0, 2048)
	symbolAnchorByID := map[string][2]float64{}
	symbolIDsByFile := map[string][]string{}
	count := 0
	minBoundaryClearance := symbolBoundaryClearanceWorld(proj)
	for _, file := range files {
		syms := symbolsByFile[file]
		if len(syms) == 0 {
			continue
		}
		region := fileRegions[file]
		if region.Area <= 0 {
			continue
		}
		sorted := append([]query.ProjectSymbol(nil), syms...)
		sort.Slice(sorted, func(i, j int) bool {
			if sorted[i].StartLine != sorted[j].StartLine {
				return sorted[i].StartLine < sorted[j].StartLine
			}
			if sorted[i].Name != sorted[j].Name {
				return sorted[i].Name < sorted[j].Name
			}
			return sorted[i].ID < sorted[j].ID
		})
		// 符号 = 圆圈+字母徽章点（前端按 symbolKind 画 F/M/C/S/I/E/T/K/V；色块仅到文件层级，不再画符号/容器多边形）。
		// 位置 = FileRegion 内 degree 中心优先的真实 symbol anchor；seed rect 不再作为路由事实源。
		sl := arrangeSymbolsInRegionWithOptions(syms, membership, degreeBySymbol, region, symbolLayoutOptions{minBoundaryClearance: minBoundaryClearance})
		for i := range sorted {
			s := sorted[i]
			anchor, ok := sl.anchor[s.ID]
			if !ok {
				continue
			}
			symbolAnchorByID[s.ID] = [2]float64{anchor.x, anchor.y}
			symbolIDsByFile[file] = append(symbolIDsByFile[file], s.ID)
			count++
			boundaryClearance := region.DistanceToBoundary(anchor)
			neighborSpacing := sl.nearestSpacing[s.ID]
			var neighborSpacingProp any
			if !math.IsInf(neighborSpacing, 0) && !math.IsNaN(neighborSpacing) {
				neighborSpacingProp = roundCoord(neighborSpacing)
			}
			props := map[string]any{
				"kind": "symbol", "symbolId": s.ID, "fileId": file,
				"name": s.Name, "symbolKind": s.Kind, "loc": s.EndLine - s.StartLine + 1,
				"startLine": s.StartLine, "endLine": s.EndLine,
				"degree": sl.degree[s.ID], "layoutRank": sl.rank[s.ID],
				"boundaryClearanceWorld":    roundCoord(boundaryClearance),
				"minSymbolZoom":             symbolMinZoomForBoundaryClearance(proj, boundaryClearance),
				"nearestSymbolSpacingWorld": neighborSpacingProp,
				"revealZoom":                symbolRevealZoomForNeighborSpacing(proj, neighborSpacing),
				"visibilityRank":            sl.visibilityRank[s.ID],
			}
			if sl.memberCount[s.ID] > 0 {
				props["isContainer"] = true
				props["memberCount"] = sl.memberCount[s.ID]
			}
			feats = append(feats, geoFeature{
				Type:       "Feature",
				ID:         "symbol:" + s.ID,
				Geometry:   geoGeometry{Type: "Point", Coordinates: proj.pt(anchor.x, anchor.y)},
				Properties: props,
			})
		}
	}
	// 符号徽章尺寸全局统一（前端 icon-size 只随 zoom，不按文件/loc/类型）→ 后端不再发 glyphScale。
	symbolAnchor := func(id string) ([2]float64, bool) {
		if p, ok := symbolAnchorByID[id]; ok {
			return p, true
		}
		return [2]float64{}, false
	}

	// 楼内关系边（符号级边捆绑）：沿符号级 backbone 路由 + 逐段流量累加 →
	// 共享段合并成粗街道（路网观感、bundling），取代旧矩形网格 fileRouter。确定性顺序。
	// 每条 relEdge 要素保留（几何 = 路由折线，供未来 focus 重接，dormant）；新增 bundle 段要素作常显路网。
	for _, file := range files {
		edges := intraEdges[file]
		if len(edges) == 0 {
			continue
		}
		sort.Slice(edges, func(i, j int) bool {
			if edges[i].src != edges[j].src {
				return edges[i].src < edges[j].src
			}
			if edges[i].dst != edges[j].dst {
				return edges[i].dst < edges[j].dst
			}
			return edges[i].rel < edges[j].rel
		})
		router := symbolBackbone(symbolIDsByFile[file], symbolAnchorByID)
		segs := map[[4]int64]*latticeSeg{}
		for _, e := range edges {
			sp, ok1 := symbolAnchor(e.src)
			dp, ok2 := symbolAnchor(e.dst)
			if !ok1 || !ok2 {
				continue
			}
			var pts [][2]float64
			if router != nil {
				if si, ok3 := router.idx[e.src]; ok3 {
					if di, ok4 := router.idx[e.dst]; ok4 && si != di {
						if path := router.pathDirected(si, di); len(path) >= 2 {
							pts = compactPolyline(routeAlongBackbone(router, path, sp, dp))
						}
					}
				}
			}
			if pts == nil {
				pts = [][2]float64{sp, dp}
			}
			accumulatePolyWithStubDepth(segs, pts, e.rel, 2)
			coords := make([][]float64, 0, len(pts))
			for _, p := range pts {
				coords = append(coords, proj.pt(p[0], p[1]))
			}
			segmentIDs := roadSegmentIDsForPolyline("intra", file, pts)
			feats = append(feats, geoFeature{
				Type:     "Feature",
				ID:       "reledge:" + e.rel + ":" + e.src + "|" + e.dst,
				Geometry: geoGeometry{Type: "LineString", Coordinates: coords},
				Properties: map[string]any{
					"kind":       "relEdge",
					"pathId":     relationshipPathID(e.rel, e.src, e.dst),
					"relType":    e.rel,
					"scope":      "intra",
					"source":     e.src,
					"target":     e.dst,
					"segmentIds": segmentIDs,
				},
			})
		}
		feats = append(feats, buildBundleFeatures("intra", file, segs, proj)...)
	}

	// 跨文件/跨模块关系边（#3，关系网核心）：端点=房间中心，沿既有 backbone 走廊路由——同社区走文件骨架、
	// 跨社区走社区骨架（不犁过），**逐段流量累加 → 共享走廊合并成粗街道**（cross 边捆绑，全图连成路网）。
	// 缺骨架直线兜底。relEdge(每边)保留供 focus；bundle 段作常显（房间层 LOD，M3 文件路淡出后接管）。
	crossSegs := map[[4]int64]*latticeSeg{}
	sort.Slice(crossEdges, func(i, j int) bool {
		if crossEdges[i].src != crossEdges[j].src {
			return crossEdges[i].src < crossEdges[j].src
		}
		if crossEdges[i].dst != crossEdges[j].dst {
			return crossEdges[i].dst < crossEdges[j].dst
		}
		return crossEdges[i].rel < crossEdges[j].rel
	})
	for _, e := range crossEdges {
		sc, ok1 := symbolAnchor(e.src)
		dc, ok2 := symbolAnchor(e.dst)
		if !ok1 || !ok2 {
			continue
		}
		srcComm := rc.commByFile[fileOfSym[e.src]]
		dstComm := rc.commByFile[fileOfSym[e.dst]]
		var pts [][2]float64
		if srcComm != "" && srcComm == dstComm {
			if fb := rc.fileBB[srcComm]; fb != nil {
				si, ok3 := fb.idx[fileOfSym[e.src]]
				di, ok4 := fb.idx[fileOfSym[e.dst]]
				if ok3 && ok4 && si != di {
					if path := fb.pathDirected(si, di); len(path) >= 2 {
						pts = routeAlongBackbone(fb, path, sc, dc)
					}
				}
			}
		} else if srcComm != "" && dstComm != "" {
			si, ok3 := rc.commBB.idx[srcComm]
			di, ok4 := rc.commBB.idx[dstComm]
			if ok3 && ok4 && si != di {
				if path := rc.commBB.pathDirected(si, di); len(path) >= 2 {
					pts = routeAlongBackbone(rc.commBB, path, sc, dc)
				}
			}
		}
		if pts == nil {
			pts = [][2]float64{sc, dc}
		}
		// 逐段累加进全局 crossSegs：同 file-pair/comm-pair 的符号边共用 backbone gate 段 → 合并成粗走廊。
		// fan 腿（房间→gate）不标 stub，靠低 flow 自然变细（近楼发散、走廊汇聚的 fan-in 观感）。
		accumulatePoly(crossSegs, pts, e.rel, false)
		segmentIDs := roadSegmentIDsForPolyline("cross", "g", pts)
		coords := make([][]float64, 0, len(pts))
		for _, p := range pts {
			coords = append(coords, proj.pt(p[0], p[1]))
		}
		feats = append(feats, geoFeature{
			Type:     "Feature",
			ID:       "reledge:" + e.rel + ":" + e.src + "|" + e.dst,
			Geometry: geoGeometry{Type: "LineString", Coordinates: coords},
			Properties: map[string]any{
				"kind":       "relEdge",
				"pathId":     relationshipPathID(e.rel, e.src, e.dst),
				"relType":    e.rel,
				"scope":      "cross",
				"source":     e.src,
				"target":     e.dst,
				"segmentIds": segmentIDs,
			},
		})
	}
	feats = append(feats, buildBundleFeatures("cross", "g", crossSegs, proj)...)
	return feats, count
}

func symbolBackbone(ids []string, anchors map[string][2]float64) *backbone {
	unique := make([]string, 0, len(ids))
	seen := map[string]bool{}
	for _, id := range ids {
		if seen[id] {
			continue
		}
		if _, ok := anchors[id]; !ok {
			continue
		}
		seen[id] = true
		unique = append(unique, id)
	}
	sort.Strings(unique)
	if len(unique) < 2 {
		return nil
	}
	centers := make([][2]float64, len(unique))
	for i, id := range unique {
		centers[i] = anchors[id]
	}
	return pointsToBackbone(unique, centers)
}

func compactPolyline(poly [][2]float64) [][2]float64 {
	if len(poly) < 2 {
		return poly
	}
	out := make([][2]float64, 0, len(poly))
	for _, p := range poly {
		if len(out) == 0 || math.Hypot(out[len(out)-1][0]-p[0], out[len(out)-1][1]-p[1]) > 1e-6 {
			out = append(out, p)
		}
	}
	if len(out) < 2 {
		return poly[:2]
	}
	return out
}

func relationshipPathID(rel, src, dst string) string {
	return "path:" + rel + ":" + src + "|" + dst
}

// biggestRing 取环组里面积最大的环（标签锚点取它内部，避免落在小碎岛）。
func biggestRing(rings [][][2]float64) [][2]float64 {
	var best [][2]float64
	bestA := -1.0
	for _, r := range rings {
		if a := ringArea(r); a > bestA {
			bestA, best = a, r
		}
	}
	return best
}

// ringsToMultiPolygon 把世界坐标环组投影为 GeoJSON MultiPolygon coordinates（每环闭合）。
// 环先经 Chaikin 平滑：网格并集的阶梯边缘磨圆（清爽几何风，task 202607042257-map-redesign）。
func ringsToMultiPolygon(rings [][][2]float64, proj projection) [][][][]float64 {
	mp := make([][][][]float64, 0, len(rings))
	for _, ring := range rings {
		smoothed := smoothRing(ring)
		coords := make([][]float64, 0, len(smoothed)+1)
		for _, p := range smoothed {
			coords = append(coords, proj.pt(p[0], p[1]))
		}
		if len(coords) > 0 {
			coords = append(coords, coords[0])
		}
		mp = append(mp, [][][]float64{coords})
	}
	return mp
}

// smoothRing 把网格并集环变成干净色块：先 RDP 简化消掉细密台阶（≈975 点的
// 高频锯齿，单靠 Chaikin 切角宏观仍是毛边——live 截图实证），再 Chaikin 圆角。
// epsilon 自适应：平均边长 ×3（吃掉 1-2 个 cell 的台阶），上限 bbox 短边 5%（防小岛失形）。
func smoothRing(ring [][2]float64) [][2]float64 {
	if len(ring) < 8 {
		return chaikinRing(ring, 2)
	}
	perimeter := 0.0
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for i, p := range ring {
		q := ring[(i+1)%len(ring)]
		perimeter += math.Hypot(q[0]-p[0], q[1]-p[1])
		minX, maxX = math.Min(minX, p[0]), math.Max(maxX, p[0])
		minY, maxY = math.Min(minY, p[1]), math.Max(maxY, p[1])
	}
	eps := perimeter / float64(len(ring)) * 3
	if cap := math.Min(maxX-minX, maxY-minY) * 0.05; cap > 0 && eps > cap {
		eps = cap
	}
	simplified := rdpClosedRing(ring, eps)
	if len(simplified) < 4 {
		simplified = ring
	}
	return chaikinRing(simplified, 2)
}

// rdpClosedRing 对闭合环做 Douglas-Peucker：以「点 0 与离它最远的点」为锚拆成
// 两条开折线分别简化再拼回（闭环 RDP 的标准做法）。
func rdpClosedRing(ring [][2]float64, eps float64) [][2]float64 {
	far, farDist := 0, -1.0
	for i, p := range ring {
		d := math.Hypot(p[0]-ring[0][0], p[1]-ring[0][1])
		if d > farDist {
			farDist, far = d, i
		}
	}
	if far == 0 {
		return ring
	}
	first := rdpOpen(ring[:far+1], eps)
	tail := make([][2]float64, 0, len(ring)-far+1)
	tail = append(tail, ring[far:]...)
	tail = append(tail, ring[0])
	second := rdpOpen(tail, eps)
	out := make([][2]float64, 0, len(first)+len(second))
	out = append(out, first...)
	if len(second) > 2 {
		out = append(out, second[1:len(second)-1]...)
	}
	return out
}

func rdpOpen(points [][2]float64, eps float64) [][2]float64 {
	if len(points) < 3 {
		return points
	}
	a, b := points[0], points[len(points)-1]
	maxDist, index := -1.0, 0
	for i := 1; i < len(points)-1; i++ {
		d := perpDist(points[i], a, b)
		if d > maxDist {
			maxDist, index = d, i
		}
	}
	if maxDist <= eps {
		return [][2]float64{a, b}
	}
	left := rdpOpen(points[:index+1], eps)
	right := rdpOpen(points[index:], eps)
	out := make([][2]float64, 0, len(left)+len(right)-1)
	out = append(out, left[:len(left)-1]...)
	out = append(out, right...)
	return out
}

func perpDist(p, a, b [2]float64) float64 {
	dx, dy := b[0]-a[0], b[1]-a[1]
	length := math.Hypot(dx, dy)
	if length == 0 {
		return math.Hypot(p[0]-a[0], p[1]-a[1])
	}
	return math.Abs(dx*(a[1]-p[1])-(a[0]-p[0])*dy) / length
}

// chaikinRing 对闭合环做 Chaikin 切角平滑（iterations 次）。输入输出均为未闭合环
// （闭合点由调用方追加）；点数不足时原样返回。每次迭代点数翻倍，调用方控制次数。
func chaikinRing(ring [][2]float64, iterations int) [][2]float64 {
	for iter := 0; iter < iterations; iter++ {
		if len(ring) < 4 {
			return ring
		}
		out := make([][2]float64, 0, len(ring)*2)
		for i := range ring {
			p := ring[i]
			q := ring[(i+1)%len(ring)]
			out = append(out,
				[2]float64{p[0]*0.75 + q[0]*0.25, p[1]*0.75 + q[1]*0.25},
				[2]float64{p[0]*0.25 + q[0]*0.75, p[1]*0.25 + q[1]*0.75},
			)
		}
		ring = out
	}
	return ring
}

// ringsBBoxRect 取环组世界 bbox 矩形（容器区作关系边端点 / 路由用）。
func ringsBBoxRect(rings [][][2]float64) layout.Rect {
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for _, ring := range rings {
		for _, p := range ring {
			minX, minY = math.Min(minX, p[0]), math.Min(minY, p[1])
			maxX, maxY = math.Max(maxX, p[0]), math.Max(maxY, p[1])
		}
	}
	if math.IsInf(minX, 1) {
		return layout.Rect{}
	}
	return layout.Rect{X: minX, Y: minY, W: maxX - minX, H: maxY - minY}
}

// shortPkgName 取包路径末 1-2 段作显示标签（如 pkg/graph/neo4j → graph/neo4j），全路径太长。
func shortPkgName(pkg string) string {
	pkg = strings.Trim(pkg, "/")
	if pkg == "" {
		return "(root)"
	}
	parts := strings.Split(pkg, "/")
	if len(parts) <= 2 {
		return pkg
	}
	return strings.Join(parts[len(parts)-2:], "/")
}

// arrangeBuildings 返回 fileID → 重排后楼 rect（仅含落在有效区 bounds 内的文件）。
// 嵌套 treemap：社区 → **包** → 文件（同包文件在社区内聚拢成块），让按包画的 territory 成块而非碎沫。
// pkgOfFile = 文件→包。
func arrangeBuildings(result *layout.Result, blockByFile map[string]layout.FileBlock, pkgOfFile map[string]string) map[string]layout.Rect {
	commBounds := make(map[string]layout.Rect, len(result.Communities))
	for _, c := range result.Communities {
		if c.Bounds.W > 0 && c.Bounds.H > 0 {
			commBounds[c.ID] = c.Bounds
		}
	}
	// 社区 → 包 → 文件 items。
	byCommPkg := map[string]map[string][]treeItem{}
	seen := map[string]bool{}
	for _, n := range result.Nodes {
		if n.Level != layout.LevelFile || n.FileID == "" || seen[n.FileID] {
			continue
		}
		seen[n.FileID] = true
		if _, ok := commBounds[n.CommunityID]; !ok {
			continue
		}
		pkg := pkgOfFile[n.FileID]
		if pkg == "" {
			pkg = "(root)"
		}
		if byCommPkg[n.CommunityID] == nil {
			byCommPkg[n.CommunityID] = map[string][]treeItem{}
		}
		byCommPkg[n.CommunityID][pkg] = append(byCommPkg[n.CommunityID][pkg], treeItem{
			id: n.FileID, w: areaTierWeight(blockByFile[n.FileID].AreaTier),
		})
	}
	out := make(map[string]layout.Rect, len(result.Nodes))
	for cid, pkgFiles := range byCommPkg {
		inner := insetRect(commBounds[cid], districtInset)
		if inner.W <= 0 || inner.H <= 0 {
			continue
		}
		// 先 treemap 包（权重=包内文件权重和），同包文件落同一子块 → 聚拢。
		pkgItems := make([]treeItem, 0, len(pkgFiles))
		for pkg, files := range pkgFiles {
			w := 0.0
			for _, fi := range files {
				w += fi.w
			}
			pkgItems = append(pkgItems, treeItem{id: pkg, w: w})
		}
		pkgRects := squarifyTreemap(pkgItems, inner, packageSubPad)
		// 再在每个包子块内 treemap 文件。
		for pkg, prect := range pkgRects {
			pinner := insetRect(prect, packageSubPad/2)
			if pinner.W <= 0 || pinner.H <= 0 {
				pinner = prect
			}
			for id, r := range squarifyTreemap(pkgFiles[pkg], pinner, streetPad) {
				out[id] = r
			}
		}
	}
	return out
}

// packageSpread 求一个包的"分散度"（0..1）：其建筑中心包围盒对角线 / 全图对角线。
// 越大=该包文件在调用图布局里散得越开 → 功能越分散、内聚性越低（架构信号）。
func packageSpread(pkg string, buildingRects map[string]layout.Rect, pkgOfFile map[string]string, world [4]float64) float64 {
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	n := 0
	for f, r := range buildingRects {
		if pkgOfFile[f] != pkg {
			continue
		}
		cx, cy := r.CenterX(), r.CenterY()
		minX, minY = math.Min(minX, cx), math.Min(minY, cy)
		maxX, maxY = math.Max(maxX, cx), math.Max(maxY, cy)
		n++
	}
	if n < 2 {
		return 0
	}
	pkgDiag := math.Hypot(maxX-minX, maxY-minY)
	worldDiag := math.Hypot(world[2]-world[0], world[3]-world[1])
	if worldDiag <= 0 {
		return 0
	}
	s := pkgDiag / worldDiag
	if s > 1 {
		s = 1
	}
	return s
}

// areaTierWeight 把 AreaTier 1..5 映射到代表函数数（treemap 权；区分大小文件）。
func areaTierWeight(tier int) float64 {
	switch tier {
	case 1:
		return 2
	case 2:
		return 6
	case 3:
		return 15
	case 4:
		return 40
	case 5:
		return 80
	}
	return 4
}

func insetRect(r layout.Rect, d float64) layout.Rect {
	if 2*d >= r.W || 2*d >= r.H {
		d = math.Min(r.W, r.H) / 4
	}
	return layout.Rect{X: r.X + d, Y: r.Y + d, W: r.W - 2*d, H: r.H - 2*d}
}

type treeItem struct {
	id string
	w  float64
}

// squarifyTreemap 平方化 treemap（经典 Bruls）：带权 items 打包进 rect，每块内缩 pad 留街道。
// 沿短边累积成行，aspect 变差即固定该行。确定性（权降序，tie id）。
func squarifyTreemap(items []treeItem, rect layout.Rect, pad float64) map[string]layout.Rect {
	out := make(map[string]layout.Rect, len(items))
	if len(items) == 0 || rect.W <= 0 || rect.H <= 0 {
		return out
	}
	sorted := append([]treeItem(nil), items...)
	sort.Slice(sorted, func(i, j int) bool {
		if sorted[i].w != sorted[j].w {
			return sorted[i].w > sorted[j].w
		}
		return sorted[i].id < sorted[j].id
	})
	var total float64
	for i := range sorted {
		if sorted[i].w <= 0 {
			sorted[i].w = 1
		}
		total += sorted[i].w
	}
	scale := (rect.W * rect.H) / total
	scaled := make([]float64, len(sorted))
	for i := range sorted {
		scaled[i] = sorted[i].w * scale
	}
	free := rect
	i := 0
	for i < len(sorted) {
		side := math.Min(free.W, free.H)
		start := i
		bestWorst := math.Inf(1)
		for i < len(sorted) {
			rowMin, rowMax, sum := math.Inf(1), 0.0, 0.0
			for k := start; k <= i; k++ {
				a := scaled[k]
				sum += a
				if a < rowMin {
					rowMin = a
				}
				if a > rowMax {
					rowMax = a
				}
			}
			w := worstAspect(sum, rowMin, rowMax, side)
			if i > start && w > bestWorst {
				break
			}
			bestWorst = w
			i++
		}
		layoutTreeRow(sorted, scaled, start, i, &free, pad, out)
	}
	return out
}

func worstAspect(sum, min, max, side float64) float64 {
	if sum <= 0 || side <= 0 {
		return math.Inf(1)
	}
	s2 := sum * sum
	side2 := side * side
	return math.Max(side2*max/s2, s2/(side2*min))
}

func layoutTreeRow(items []treeItem, scaled []float64, start, end int, free *layout.Rect, pad float64, out map[string]layout.Rect) {
	var sum float64
	for k := start; k < end; k++ {
		sum += scaled[k]
	}
	if sum <= 0 {
		return
	}
	if free.W >= free.H {
		cw := sum / free.H // 列宽（沿短边 free.H 堆）
		y := free.Y
		for k := start; k < end; k++ {
			h := scaled[k] / cw
			out[items[k].id] = padRect(layout.Rect{X: free.X, Y: y, W: cw, H: h}, pad)
			y += h
		}
		free.X += cw
		free.W -= cw
	} else {
		rh := sum / free.W // 行高（沿短边 free.W 铺）
		x := free.X
		for k := start; k < end; k++ {
			w := scaled[k] / rh
			out[items[k].id] = padRect(layout.Rect{X: x, Y: free.Y, W: w, H: rh}, pad)
			x += w
		}
		free.Y += rh
		free.H -= rh
	}
}

// padRect 把 rect 四周内缩 pad/2（留街道）；过小则保 60%。
func padRect(r layout.Rect, pad float64) layout.Rect {
	nw, nh := r.W-pad, r.H-pad
	if nw < 1 {
		nw = math.Max(r.W*0.6, 0.5)
	}
	if nh < 1 {
		nh = math.Max(r.H*0.6, 0.5)
	}
	return layout.Rect{X: r.X + (r.W-nw)/2, Y: r.Y + (r.H-nh)/2, W: nw, H: nh}
}
