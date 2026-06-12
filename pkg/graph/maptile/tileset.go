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
	nodes  *mapv1.NodeColumns
	roads  *mapv1.RoadColumns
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
			nodes:  &mapv1.NodeColumns{},
			roads:  &mapv1.RoadColumns{},
			labels: &mapv1.LabelSet{},
		}
		s.tiles[k] = t
	}
	return t
}

// appendNode 把一个地块（社区/文件街区）以列式追加进瓦片的 NodeColumns。
func appendNode(n *mapv1.NodeColumns, id string, r layout.Rect, level int, communityID string, areaTier, symbolCount int) {
	n.Id = append(n.Id, id)
	n.X = append(n.X, r.X)
	n.Y = append(n.Y, r.Y)
	n.W = append(n.W, r.W)
	n.H = append(n.H, r.H)
	n.AreaTier = append(n.AreaTier, int32(areaTier))
	n.CommunityId = append(n.CommunityId, communityID)
	n.Level = append(n.Level, int32(level))
	n.SymbolCount = append(n.SymbolCount, int32(symbolCount))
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
			Nodes:         t.nodes,
			Roads:         t.roads,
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
