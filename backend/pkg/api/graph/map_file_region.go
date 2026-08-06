package graph

import (
	"math"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// FileRegion 是 graph map 中文件级几何事实源。Rings 来自最终可视 file province；
// fallbackRect 只在 province 缺失时兜底，不是主几何。
type FileRegion struct {
	FileID       string
	Rings        [][][2]float64
	BBox         layout.Rect
	Area         float64
	VisualCenter point2
	LabelAnchor  point2
	InRadius     float64

	fallbackRect layout.Rect
	hasProvince  bool
}

func buildFileRegions(buildingRects map[string]layout.Rect, fileProvinces map[string][][][2]float64) map[string]FileRegion {
	ids := make([]string, 0, len(buildingRects)+len(fileProvinces))
	seen := map[string]bool{}
	for id := range buildingRects {
		ids = append(ids, id)
		seen[id] = true
	}
	for id := range fileProvinces {
		if !seen[id] {
			ids = append(ids, id)
			seen[id] = true
		}
	}
	sort.Strings(ids)

	out := make(map[string]FileRegion, len(ids))
	for _, id := range ids {
		out[id] = newFileRegion(id, buildingRects[id], fileProvinces[id])
	}
	return out
}

func newFileRegion(fileID string, fallback layout.Rect, rings [][][2]float64) FileRegion {
	valid := make([][][2]float64, 0, len(rings))
	for _, ring := range rings {
		if len(ring) >= 3 && ringArea(ring) > 0 {
			cp := append([][2]float64(nil), ring...)
			valid = append(valid, cp)
		}
	}
	if len(valid) == 0 {
		center := point2{x: fallback.CenterX(), y: fallback.CenterY()}
		return FileRegion{
			FileID: fileID, BBox: fallback, Area: math.Max(fallback.W*fallback.H, 1),
			VisualCenter: center, LabelAnchor: point2{x: fallback.CenterX(), y: fallback.Y},
			InRadius: math.Max(math.Min(fallback.W, fallback.H)/2, 1), fallbackRect: fallback,
		}
	}

	bbox := ringsBBoxRect(valid)
	best := biggestRing(valid)
	visual := fileRegionInteriorPoint(valid, best)
	label := ringTopAnchor(best)
	area := 0.0
	for _, ring := range valid {
		area += ringArea(ring)
	}
	inRadius := fileRegionDistanceToBoundary(point2{x: visual[0], y: visual[1]}, valid)
	if inRadius <= 0 || math.IsInf(inRadius, 0) || math.IsNaN(inRadius) {
		inRadius = math.Max(math.Min(bbox.W, bbox.H)*0.1, 1)
	}
	return FileRegion{
		FileID: fileID, Rings: valid, BBox: bbox, Area: math.Max(area, 1),
		VisualCenter: point2{x: visual[0], y: visual[1]},
		LabelAnchor:  point2{x: label[0], y: label[1]},
		InRadius:     inRadius,
		fallbackRect: fallback,
		hasProvince:  true,
	}
}

func fileRegionInteriorPoint(rings [][][2]float64, preferred [][2]float64) [2]float64 {
	if len(preferred) >= 3 {
		if p := ringInteriorPoint(preferred); pointInProvince(point2{x: p[0], y: p[1]}, rings) {
			return p
		}
	}
	var best [2]float64
	bestD := -1.0
	for _, ring := range rings {
		if len(ring) < 3 {
			continue
		}
		p := ringInteriorPoint(ring)
		q := point2{x: p[0], y: p[1]}
		if !pointInProvince(q, rings) {
			continue
		}
		if d := fileRegionDistanceToBoundary(q, rings); d > bestD {
			bestD = d
			best = p
		}
	}
	if bestD >= 0 {
		return best
	}
	if len(preferred) >= 3 {
		return ringCentroid(preferred)
	}
	return [2]float64{0, 0}
}

func (fr FileRegion) Contains(p point2) bool {
	if fr.hasProvince {
		return pointInProvince(p, fr.Rings)
	}
	return pointInRect(p, fr.BBox)
}

func (fr FileRegion) DistanceToBoundary(p point2) float64 {
	if fr.hasProvince {
		return fileRegionDistanceToBoundary(p, fr.Rings)
	}
	return math.Min(math.Min(p.x-fr.BBox.X, fr.BBox.Right()-p.x), math.Min(p.y-fr.BBox.Y, fr.BBox.Bottom()-p.y))
}

func fileRegionDistanceToBoundary(p point2, rings [][][2]float64) float64 {
	best := math.Inf(1)
	q := [2]float64{p.x, p.y}
	for _, ring := range rings {
		if len(ring) < 3 {
			continue
		}
		if d := distPointToRing(q, ring); d < best {
			best = d
		}
	}
	return best
}

func (fr FileRegion) BoundaryExit(from, toward point2) point2 {
	if !fr.hasProvince {
		p := rectExit(from.x, from.y, toward.x, toward.y, fr.BBox)
		return point2{x: p[0], y: p[1]}
	}
	dx, dy := toward.x-from.x, toward.y-from.y
	if dx == 0 && dy == 0 {
		return from
	}
	ts := make([]float64, 0, 16)
	for _, ring := range fr.Rings {
		for i := range ring {
			if t, ok := raySegmentIntersection(from, dx, dy, ring[i], ring[(i+1)%len(ring)]); ok {
				ts = append(ts, t)
			}
		}
	}
	sort.Float64s(ts)
	scale := math.Max(math.Hypot(fr.BBox.W, fr.BBox.H), 1)
	eps := 1e-6 / scale
	for _, t := range ts {
		if t <= 1e-8 {
			continue
		}
		before := point2{x: from.x + dx*math.Max(t-eps, 0), y: from.y + dy*math.Max(t-eps, 0)}
		after := point2{x: from.x + dx*(t+eps), y: from.y + dy*(t+eps)}
		if fr.Contains(before) && !fr.Contains(after) {
			return point2{x: from.x + dx*t, y: from.y + dy*t}
		}
	}
	if len(ts) > 0 {
		t := ts[len(ts)-1]
		return point2{x: from.x + dx*t, y: from.y + dy*t}
	}
	return from
}

func (fr FileRegion) InsetFromBoundary(from, toward point2, clearance float64) point2 {
	if fr.Contains(toward) && fr.DistanceToBoundary(toward) >= clearance {
		return toward
	}
	exit := fr.BoundaryExit(from, toward)
	dx, dy := toward.x-from.x, toward.y-from.y
	l := math.Hypot(dx, dy)
	if l == 0 {
		return from
	}
	p := point2{x: exit.x - dx/l*clearance, y: exit.y - dy/l*clearance}
	if fr.Contains(p) {
		return p
	}
	return pullTowardRegionCenterUntilInside(fr.VisualCenter, p, fr)
}

func pullTowardRegionCenterUntilInside(center, p point2, fr FileRegion) point2 {
	for i := 0; i < 24; i++ {
		if fr.Contains(p) {
			return p
		}
		p = point2{x: (p.x + center.x) / 2, y: (p.y + center.y) / 2}
	}
	return center
}
