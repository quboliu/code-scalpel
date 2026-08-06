package maptile

import (
	"math"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

// gridParams 包裹 proto GridParams + 世界→cell 换算。
type gridParams struct {
	*mapv1.GridParams
}

// newGridParams 按世界框 + 目标 cell 边长建网格；cell 数超 maxPerAxis 时放大 cell。
func newGridParams(b *mapv1.WorldBounds, cellSize float64, maxPerAxis int) gridParams {
	w := b.GetMaxX() - b.GetMinX()
	h := b.GetMaxY() - b.GetMinY()
	if w <= 0 {
		w = 1
	}
	if h <= 0 {
		h = 1
	}
	if cellSize <= 0 {
		// 自适应：让较长轴约 maxPerAxis/2 个 cell。
		cellSize = math.Max(w, h) / math.Max(float64(maxPerAxis)/2, 1)
	}
	if cellSize <= 0 {
		cellSize = 1
	}
	cols := int(math.Ceil(w/cellSize)) + 1
	rows := int(math.Ceil(h/cellSize)) + 1
	for (cols > maxPerAxis || rows > maxPerAxis) && maxPerAxis > 0 {
		cellSize *= 1.5
		cols = int(math.Ceil(w/cellSize)) + 1
		rows = int(math.Ceil(h/cellSize)) + 1
	}
	if cols < 1 {
		cols = 1
	}
	if rows < 1 {
		rows = 1
	}
	return gridParams{&mapv1.GridParams{
		OriginX:  b.GetMinX(),
		OriginY:  b.GetMinY(),
		CellSize: cellSize,
		Cols:     int32(cols),
		Rows:     int32(rows),
	}}
}

func (g gridParams) cellOf(x, y float64) (int32, int32) {
	cx := int32(math.Floor((x - g.GetOriginX()) / g.GetCellSize()))
	cy := int32(math.Floor((y - g.GetOriginY()) / g.GetCellSize()))
	cx = clamp32(cx, 0, g.GetCols()-1)
	cy = clamp32(cy, 0, g.GetRows()-1)
	return cx, cy
}

func clamp32(v, lo, hi int32) int32 {
	if hi < lo {
		hi = lo
	}
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

// tileKey 唯一标识一个瓦片。
type tileKey struct {
	lod, cx, cy int32
}

// tile 是产线过程中的瓦片累加器（列式 builder）。
type tile struct {
	cards  *mapv1.CardColumns
	edges  *mapv1.EdgeColumns
	labels *mapv1.LabelSet
}

// tileSet 累加全套瓦片，确定性输出。
type tileSet struct {
	projectID string
	version   string
	tiles     map[tileKey]*tile
}

func newTileSet(projectID, version string) *tileSet {
	return &tileSet{projectID: projectID, version: version, tiles: map[tileKey]*tile{}}
}

func (s *tileSet) get(lod, cx, cy int32) *tile {
	k := tileKey{lod, cx, cy}
	t, ok := s.tiles[k]
	if !ok {
		t = &tile{
			cards:  &mapv1.CardColumns{},
			edges:  &mapv1.EdgeColumns{},
			labels: &mapv1.LabelSet{},
		}
		s.tiles[k] = t
	}
	return t
}

// appendCard 把一个文件卡片以列式追加进瓦片的 CardColumns。
func appendCard(c *mapv1.CardColumns, b layout.FileBlock, title, subtitle string) {
	c.Id = append(c.Id, b.FileID)
	c.X = append(c.X, b.Rect.X)
	c.Y = append(c.Y, b.Rect.Y)
	c.W = append(c.W, b.Rect.W)
	c.H = append(c.H, b.Rect.H)
	c.Title = append(c.Title, title)
	c.Subtitle = append(c.Subtitle, subtitle)
	c.CommunityId = append(c.CommunityId, b.CommunityID)
	c.Level = append(c.Level, int32(layout.LevelFile))
	c.SymbolCount = append(c.SymbolCount, int32(b.SymbolCount))
	c.AreaTier = append(c.AreaTier, int32(b.AreaTier))
}

// appendEdge 把一条 ELK 边路由以列式追加进 EdgeColumns（共用于 z2 瓦片与低清层）。
// offset 维护 points 的「点」区间起点；首次追加补 offset[0]=0。
func appendEdge(ec *mapv1.EdgeColumns, e *layout.EdgeRoute) {
	if len(e.Points) < 2 {
		return
	}
	if len(ec.Offset) == 0 {
		ec.Offset = append(ec.Offset, 0)
	}
	for _, pt := range e.Points {
		ec.Points = append(ec.Points, pt[0], pt[1])
	}
	ec.Offset = append(ec.Offset, int32(len(ec.Points)/2))
	ec.SourcePortX = append(ec.SourcePortX, e.SourcePort[0])
	ec.SourcePortY = append(ec.SourcePortY, e.SourcePort[1])
	ec.TargetPortX = append(ec.TargetPortX, e.TargetPort[0])
	ec.TargetPortY = append(ec.TargetPortY, e.TargetPort[1])
	ec.Arrow = append(ec.Arrow, int32(e.Arrow))
	ec.SemanticClass = append(ec.SemanticClass, e.SemanticClass)
	ec.Weight = append(ec.Weight, int32(e.Weight))
	ec.CornerRadius = append(ec.CornerRadius, e.CornerRadius)
	ec.CrossCommunity = append(ec.CrossCommunity, e.CrossCommunity)
	ec.CommunityA = append(ec.CommunityA, e.CommunityA)
	ec.CommunityB = append(ec.CommunityB, e.CommunityB)
	ec.SourceId = append(ec.SourceId, e.SourceID)
	ec.TargetId = append(ec.TargetId, e.TargetID)
}

// list 返回确定性排序的全套 MapTile。
func (s *tileSet) list() []*mapv1.MapTile {
	keys := make([]tileKey, 0, len(s.tiles))
	for k := range s.tiles {
		keys = append(keys, k)
	}
	sortKeys(keys)
	out := make([]*mapv1.MapTile, 0, len(keys))
	for _, k := range keys {
		t := s.tiles[k]
		out = append(out, &mapv1.MapTile{
			ProjectId:     s.projectID,
			LayoutVersion: s.version,
			Lod:           k.lod,
			CellX:         k.cx,
			CellY:         k.cy,
			Cards:         t.cards,
			Edges:         t.edges,
			Labels:        t.labels,
		})
	}
	return out
}

// cellIndex 输出各 LOD 的非空瓦片索引（确定性）。
func (s *tileSet) cellIndex() []*mapv1.CellIndex {
	byLod := map[int32]*mapv1.CellIndex{}
	keys := make([]tileKey, 0, len(s.tiles))
	for k := range s.tiles {
		keys = append(keys, k)
	}
	sortKeys(keys)
	lods := make([]int32, 0)
	for _, k := range keys {
		ci, ok := byLod[k.lod]
		if !ok {
			ci = &mapv1.CellIndex{Lod: k.lod}
			byLod[k.lod] = ci
			lods = append(lods, k.lod)
		}
		ci.CellX = append(ci.CellX, k.cx)
		ci.CellY = append(ci.CellY, k.cy)
	}
	sort.Slice(lods, func(i, j int) bool { return lods[i] < lods[j] })
	out := make([]*mapv1.CellIndex, 0, len(lods))
	for _, l := range lods {
		out = append(out, byLod[l])
	}
	return out
}

func sortKeys(keys []tileKey) {
	sort.Slice(keys, func(i, j int) bool {
		if keys[i].lod != keys[j].lod {
			return keys[i].lod < keys[j].lod
		}
		if keys[i].cx != keys[j].cx {
			return keys[i].cx < keys[j].cx
		}
		return keys[i].cy < keys[j].cy
	})
}
