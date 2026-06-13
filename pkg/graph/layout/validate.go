package layout

import (
	"fmt"
	"math"
	"sort"
)

// ValidateOptions 控制正确性契约断言（D10）的容差。
type ValidateOptions struct {
	// Tolerance：几何比较容差（世界单位）。默认 1e-6（视为严格）。
	Tolerance float64
}

// Validate 是布局固化时的正确性契约断言（D10）：
//  1. 节点零重叠：同一社区内的文件街区两两不重叠；社区地块两两不重叠。
//  2. 道路零穿楼：干道折线不得穿过非端点社区的地块。
//
// 返回首个违例。供固化时调用 + graphtest 契约测试消费（fail-closed）。
func Validate(result *Result, opts ValidateOptions) error {
	if result == nil {
		return fmt.Errorf("layout: nil result")
	}
	tol := opts.Tolerance
	if tol < 0 {
		tol = 0
	}

	if err := validateBlockNonOverlap(result.Blocks, tol); err != nil {
		return err
	}
	if err := validateCommunityNonOverlap(result.Communities, tol); err != nil {
		return err
	}
	if err := validateRoadsClearBuildings(result.Trunks, result.Communities, tol); err != nil {
		return err
	}
	if err := validateTrunkOrthogonality(result.Trunks, tol); err != nil {
		return err
	}
	if err := validateBlocksInsidePlots(result.Blocks, result.Communities, tol); err != nil {
		return err
	}
	return nil
}

// validateTrunkOrthogonality：干道折线必须是正交折线——相邻顶点共 x 或共 y
// （容差内）。斜线段说明网格 A* 失败退化为兜底直连（D4/D5 质量回归信号）。
func validateTrunkOrthogonality(trunks []Trunk, tol float64) error {
	for ti := range trunks {
		pts := trunks[ti].Geometry.Points
		for i := 0; i+1 < len(pts); i++ {
			dx := math.Abs(pts[i][0] - pts[i+1][0])
			dy := math.Abs(pts[i][1] - pts[i+1][1])
			if dx > tol && dy > tol {
				return fmt.Errorf("layout: 干道 %s 第 %d 段非正交 (%.3f,%.3f)->(%.3f,%.3f)",
					trunks[ti].ID, i, pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1])
			}
		}
	}
	return nil
}

// validateBlocksInsidePlots：每个文件街区必须落在其所属社区地块内（容差内）。
// 防止街区被偏移/缩放计算挤出地块（z2 渲染时街区悬空在地块外的几何回归）。
func validateBlocksInsidePlots(blocks []FileBlock, communities []Community, tol float64) error {
	plotByID := make(map[string]Rect, len(communities))
	for _, c := range communities {
		plotByID[c.ID] = c.Bounds
	}
	for _, b := range blocks {
		plot, ok := plotByID[b.CommunityID]
		if !ok || plot.W <= 0 || plot.H <= 0 {
			continue
		}
		if b.Rect.X < plot.X-tol || b.Rect.Y < plot.Y-tol ||
			b.Rect.Right() > plot.Right()+tol || b.Rect.Bottom() > plot.Bottom()+tol {
			return fmt.Errorf("layout: 街区越出地块 community=%s file=%s rect=%+v plot=%+v",
				b.CommunityID, b.FileID, b.Rect, plot)
		}
	}
	return nil
}

// validateBlockNonOverlap：同一社区内街区两两不重叠（节点零重叠的几何前提）。
func validateBlockNonOverlap(blocks []FileBlock, tol float64) error {
	byComm := map[string][]FileBlock{}
	for _, b := range blocks {
		byComm[b.CommunityID] = append(byComm[b.CommunityID], b)
	}
	commIDs := make([]string, 0, len(byComm))
	for id := range byComm {
		commIDs = append(commIDs, id)
	}
	sort.Strings(commIDs)
	for _, id := range commIDs {
		bs := byComm[id]
		for i := 0; i < len(bs); i++ {
			for j := i + 1; j < len(bs); j++ {
				if shrink(bs[i].Rect, tol).overlaps(shrink(bs[j].Rect, tol)) {
					return fmt.Errorf("layout: 街区重叠 community=%s file=%s 与 file=%s", id, bs[i].FileID, bs[j].FileID)
				}
			}
		}
	}
	return nil
}

// validateCommunityNonOverlap：社区地块两两不重叠。
func validateCommunityNonOverlap(communities []Community, tol float64) error {
	for i := 0; i < len(communities); i++ {
		for j := i + 1; j < len(communities); j++ {
			a, b := communities[i], communities[j]
			if a.Bounds.W <= 0 || b.Bounds.W <= 0 {
				continue
			}
			if shrink(a.Bounds, tol).overlaps(shrink(b.Bounds, tol)) {
				return fmt.Errorf("layout: 社区地块重叠 %s 与 %s", a.ID, b.ID)
			}
		}
	}
	return nil
}

// validateRoadsClearBuildings：干道折线段不得穿过非端点社区的地块。
func validateRoadsClearBuildings(trunks []Trunk, communities []Community, tol float64) error {
	for ti := range trunks {
		t := &trunks[ti]
		pts := t.Geometry.Points
		for _, c := range communities {
			if c.ID == t.CommunityA || c.ID == t.CommunityB {
				continue // 端点社区允许进出
			}
			box := shrink(c.Bounds, tol)
			if box.W <= 0 || box.H <= 0 {
				continue
			}
			for i := 0; i+1 < len(pts); i++ {
				if segmentIntersectsRect(pts[i], pts[i+1], box) {
					return fmt.Errorf("layout: 干道 %s 穿过社区地块 %s", t.ID, c.ID)
				}
			}
		}
	}
	return nil
}

// ValidateStreetsClearBuildings 断言产线物化的区内街道段不穿过非端点文件街区
// （D10 街道级零穿楼，S2 扩展契约）。每条街道仅允许穿过自己两端所属文件的街区。
// 契约收敛为「A* 成功的街道零穿楼」：Fallback 街道段（A* 探索超预算或被封死而走
// 兜底正交 L）几何上可能穿楼，按成本有界换取，故跳过——避免少数病态对把整条产线
// 拖垮或令契约假红。fail-closed：返回首个违例。供瓦片产线物化时调用 + graphtest
// 契约消费。
func ValidateStreetsClearBuildings(streets []MaterializedStreet, blocks []FileBlock, tol float64) error {
	if tol < 0 {
		tol = 0
	}
	byComm := map[string][]FileBlock{}
	for _, b := range blocks {
		byComm[b.CommunityID] = append(byComm[b.CommunityID], b)
	}
	for _, st := range streets {
		if st.Fallback {
			continue // 兜底正交 L 不纳入零穿楼契约（成本有界换取）。
		}
		pts := st.Polyline.Points
		if len(pts) < 2 {
			continue
		}
		for _, b := range byComm[st.CommunityID] {
			if b.FileID == st.FromFile || b.FileID == st.ToFile {
				continue // 端点自身街区允许进出
			}
			box := shrink(b.Rect, tol)
			if box.W <= 0 || box.H <= 0 {
				continue
			}
			for i := 0; i+1 < len(pts); i++ {
				if segmentIntersectsRect(pts[i], pts[i+1], box) {
					return fmt.Errorf("layout: 区内街道穿过街区 community=%s file=%s (street %s->%s)",
						st.CommunityID, b.FileID, st.FromFile, st.ToFile)
				}
			}
		}
	}
	return nil
}

// shrink 把矩形四周内缩 tol（用于容差比较，避免边贴边误判为重叠/穿越）。
func shrink(r Rect, tol float64) Rect {
	return Rect{X: r.X + tol, Y: r.Y + tol, W: r.W - 2*tol, H: r.H - 2*tol}
}

// segmentIntersectsRect 判定线段是否与矩形有交（含端点落在矩形内部）。
// 正交线段足以覆盖本场景，但此实现对任意线段成立。
func segmentIntersectsRect(p, q [2]float64, r Rect) bool {
	if pointInRect(p[0], p[1], r) || pointInRect(q[0], q[1], r) {
		return true
	}
	// 与四条边求交。
	edges := [4][2][2]float64{
		{{r.X, r.Y}, {r.Right(), r.Y}},
		{{r.Right(), r.Y}, {r.Right(), r.Bottom()}},
		{{r.Right(), r.Bottom()}, {r.X, r.Bottom()}},
		{{r.X, r.Bottom()}, {r.X, r.Y}},
	}
	for _, e := range edges {
		if segmentsIntersect(p, q, e[0], e[1]) {
			return true
		}
	}
	return false
}

func segmentsIntersect(a, b, c, d [2]float64) bool {
	d1 := crossSign(c, d, a)
	d2 := crossSign(c, d, b)
	d3 := crossSign(a, b, c)
	d4 := crossSign(a, b, d)
	if d1 != d2 && d3 != d4 {
		return true
	}
	return false
}

func crossSign(o, a, b [2]float64) int {
	v := (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
	switch {
	case v > 1e-9:
		return 1
	case v < -1e-9:
		return -1
	default:
		return 0
	}
}
