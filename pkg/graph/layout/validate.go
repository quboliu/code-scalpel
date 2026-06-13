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

// Validate 是布局固化时的正确性契约断言（ADR 0023 修订 R / 设计 D10）。
// cartogram/router 退役后契约收敛为「节点零重叠 + ELK 边路由正交」：
//  1. 节点零重叠：同一社区内文件卡片两两不重叠；社区容器两两不重叠。
//  2. 卡片包含：每个文件卡片落在其社区容器 bounds 内（compound 包含子节点）。
//  3. 边正交：每条 ELK 边路由折线相邻顶点共 x 或共 y。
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
	if err := validateBlocksInsidePlots(result.Blocks, result.Communities, tol); err != nil {
		return err
	}
	if err := validateEdgeRouteOrthogonality(result.EdgeRoutes, tol); err != nil {
		return err
	}
	return nil
}

// validateEdgeRouteOrthogonality：ELK 边路由折线必须正交——相邻顶点共 x 或共 y
// （容差内）。斜线段说明 ELK 输出非正交或映射错误（边路由质量回归信号）。
func validateEdgeRouteOrthogonality(routes []EdgeRoute, tol float64) error {
	for ri := range routes {
		pts := routes[ri].Points
		for i := 0; i+1 < len(pts); i++ {
			dx := math.Abs(pts[i][0] - pts[i+1][0])
			dy := math.Abs(pts[i][1] - pts[i+1][1])
			if dx > tol && dy > tol {
				return fmt.Errorf("layout: 边路由 %s->%s 第 %d 段非正交 (%.3f,%.3f)->(%.3f,%.3f)",
					routes[ri].SourceID, routes[ri].TargetID, i,
					pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1])
			}
		}
	}
	return nil
}

// validateBlocksInsidePlots：每个文件卡片必须落在其所属社区容器内（容差内）。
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
			return fmt.Errorf("layout: 卡片越出容器 community=%s file=%s rect=%+v plot=%+v",
				b.CommunityID, b.FileID, b.Rect, plot)
		}
	}
	return nil
}

// validateBlockNonOverlap：同一社区内文件卡片两两不重叠（节点零重叠的几何前提）。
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
					return fmt.Errorf("layout: 卡片重叠 community=%s file=%s 与 file=%s", id, bs[i].FileID, bs[j].FileID)
				}
			}
		}
	}
	return nil
}

// validateCommunityNonOverlap：社区容器两两不重叠。
func validateCommunityNonOverlap(communities []Community, tol float64) error {
	for i := 0; i < len(communities); i++ {
		for j := i + 1; j < len(communities); j++ {
			a, b := communities[i], communities[j]
			if a.Bounds.W <= 0 || b.Bounds.W <= 0 {
				continue
			}
			if shrink(a.Bounds, tol).overlaps(shrink(b.Bounds, tol)) {
				return fmt.Errorf("layout: 社区容器重叠 %s 与 %s", a.ID, b.ID)
			}
		}
	}
	return nil
}

// shrink 把矩形四周内缩 tol（用于容差比较，避免边贴边误判为重叠/穿越）。
func shrink(r Rect, tol float64) Rect {
	return Rect{X: r.X + tol, Y: r.Y + tol, W: r.W - 2*tol, H: r.H - 2*tol}
}
