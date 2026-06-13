package graph

import (
	"context"
	"encoding/json"
	"hash/fnv"
	"math"
	"net/http"
	"path"
	"sort"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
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
	mapColorPaletteN = 10 // 与前端调色板档数一致
)

// GetMapGeoJSON 从已固化布局（Neo4j，M1 写盘）产出 GeoJSON FeatureCollection（lng/lat），
// 供前端 MapLibre 渲染（ADR 0023 修订三 / M2）。鉴权同 manifest/tiles（owner/public）。
// 只读固化几何，绝不重算布局。无地图返回 (nil, "", nil)（handler → 404）。
func (s *Service) GetMapGeoJSON(ctx context.Context, projectID, userID uuid.UUID) ([]byte, string, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, "", err
	}
	if s.neo4jClient == nil {
		return nil, "", nil
	}
	result, version, err := s.neo4jClient.ReadLayoutGeometry(ctx, projectID.String())
	if err != nil {
		return nil, "", err
	}
	if version == "" || result == nil {
		return nil, "", nil
	}
	body, err := buildMapGeoJSON(result, version)
	if err != nil {
		return nil, "", err
	}
	return body, version, nil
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
	etag := mapETag(version, "geojson")
	if match := c.GetHeader("If-None-Match"); match != "" && match == etag {
		c.Status(http.StatusNotModified)
		return
	}
	c.Header("ETag", etag)
	c.Header("Cache-Control", "private, max-age=0, must-revalidate")
	c.Data(http.StatusOK, geojsonContentType, body)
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
func buildMapGeoJSON(result *layout.Result, version string) ([]byte, error) {
	proj, world, ok := computeProjection(result)
	features := make([]geoFeature, 0, len(result.Communities)*2+len(result.Blocks)+len(result.EdgeRoutes))

	// 每社区主导包（众数，tie 取字典序最小）+ level2 楼数。readExistingLayout 的
	// Community.PackageIDs 已退化字典序不可信，故从 level2 楼节点重算主导性。
	pkgCounts := map[string]map[string]int{}
	fileCount := map[string]int{}
	for _, n := range result.Nodes {
		if n.Level != layout.LevelFile {
			continue
		}
		fileCount[n.CommunityID]++
		if n.PackageID == "" {
			continue
		}
		if pkgCounts[n.CommunityID] == nil {
			pkgCounts[n.CommunityID] = map[string]int{}
		}
		pkgCounts[n.CommunityID][n.PackageID]++
	}

	districts := 0
	if ok {
		for _, comm := range result.Communities {
			if comm.Bounds.W <= 0 || comm.Bounds.H <= 0 {
				continue
			}
			label := dominantPackage(pkgCounts[comm.ID])
			ci := colorIndex(comm.ID)
			districts++
			props := map[string]any{
				"kind":        "district",
				"communityId": comm.ID,
				"label":       label,
				"colorIndex":  ci,
				"level":       int(layout.LevelCommunity),
				"fileCount":   fileCount[comm.ID],
				"nodeCount":   comm.NodeCount,
			}
			features = append(features, geoFeature{
				Type:       "Feature",
				ID:         "district:" + comm.ID,
				Geometry:   geoGeometry{Type: "Polygon", Coordinates: [][][]float64{proj.rectRing(comm.Bounds)}},
				Properties: props,
			})
			// 区标签锚点：bounds 左上角（tab 观感）。
			features = append(features, geoFeature{
				Type:     "Feature",
				ID:       "districtLabel:" + comm.ID,
				Geometry: geoGeometry{Type: "Point", Coordinates: proj.pt(comm.Bounds.X, comm.Bounds.Y)},
				Properties: map[string]any{
					"kind":        "districtLabel",
					"communityId": comm.ID,
					"label":       label,
					"colorIndex":  ci,
					"fileCount":   fileCount[comm.ID],
				},
			})
		}
	}

	// 楼 = level2 文件。优先用固化街区矩形（block_x/y/w/h），缺失则以楼点为中心造统一卡片。
	blockByFile := make(map[string]layout.FileBlock, len(result.Blocks))
	for _, b := range result.Blocks {
		blockByFile[b.FileID] = b
	}
	buildings := make([]geoFeature, 0, len(result.Nodes))
	seenFile := map[string]bool{}
	for _, n := range result.Nodes {
		if n.Level != layout.LevelFile || n.FileID == "" || seenFile[n.FileID] {
			continue
		}
		seenFile[n.FileID] = true
		rect, areaTier := buildingRect(n, blockByFile[n.FileID])
		buildings = append(buildings, geoFeature{
			Type:     "Feature",
			ID:       "building:" + n.FileID,
			Geometry: geoGeometry{Type: "Polygon", Coordinates: [][][]float64{proj.rectRing(rect)}},
			Properties: map[string]any{
				"kind":        "building",
				"fileId":      n.FileID,
				"name":        baseName(n.FileID),
				"packageId":   n.PackageID,
				"communityId": n.CommunityID,
				"colorIndex":  colorIndex(n.CommunityID),
				"level":       int(layout.LevelFile),
				"areaTier":    areaTier,
			},
		})
	}
	sort.Slice(buildings, func(i, j int) bool { return buildings[i].ID < buildings[j].ID })
	features = append(features, buildings...)

	// 边 = M1 直线（LineString）。社区内 + 社区间，语义类着色由前端按 semanticClass 决定。
	edges := 0
	for i := range result.EdgeRoutes {
		e := &result.EdgeRoutes[i]
		if len(e.Points) < 2 {
			continue
		}
		coords := make([][]float64, 0, len(e.Points))
		for _, pt := range e.Points {
			coords = append(coords, proj.pt(pt[0], pt[1]))
		}
		edges++
		features = append(features, geoFeature{
			Type:     "Feature",
			ID:       "edge:" + e.SourceID + "|" + e.TargetID + "|" + e.SemanticClass,
			Geometry: geoGeometry{Type: "LineString", Coordinates: coords},
			Properties: map[string]any{
				"kind":           "edge",
				"semanticClass":  e.SemanticClass,
				"crossCommunity": e.CrossCommunity,
				"weight":         e.Weight,
				"source":         e.SourceID,
				"target":         e.TargetID,
			},
		})
	}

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
				"edges":     edges,
			},
		},
		Features: features,
	}
	return json.Marshal(fc)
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
	for _, c := range result.Communities {
		if c.Bounds.W <= 0 || c.Bounds.H <= 0 {
			continue
		}
		expand(c.Bounds.X, c.Bounds.Y)
		expand(c.Bounds.Right(), c.Bounds.Bottom())
	}
	for _, b := range result.Blocks {
		expand(b.Rect.X, b.Rect.Y)
		expand(b.Rect.Right(), b.Rect.Bottom())
	}
	for _, n := range result.Nodes {
		if n.Level == layout.LevelFile {
			expand(n.X, n.Y)
		}
	}
	for i := range result.EdgeRoutes {
		for _, p := range result.EdgeRoutes[i].Points {
			expand(p[0], p[1])
		}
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

// colorIndex 把社区 id 稳定哈希到调色板档位（同社区永远同色，与前端 colorIndex 对齐口径）。
func colorIndex(id string) int {
	h := fnv.New32a()
	_, _ = h.Write([]byte(id))
	return int(h.Sum32() % mapColorPaletteN)
}

// baseName 取文件路径末段（楼标题 = 文件名）。
func baseName(p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return ""
	}
	return path.Base(p)
}
