package layout

import (
	"fmt"
	"math"
)

// ValidateOptions 控制正确性契约断言（D10）的容差。
type ValidateOptions struct {
	// Tolerance：几何比较容差（世界单位）。默认 1e-6（视为严格）。
	Tolerance float64
}

// Validate 是布局固化时的正确性契约断言（ADR 0023 修订三 / M1）。力导向 + 社区聚类
// 模型下契约为：
//  1. 几何有限：节点坐标、社区 bounds 无 NaN/Inf（世界有界前提）。
//  2. 社区不重叠：社区区域（Bounds）两两不重叠（去重叠打包保证）。
//  3. 卡片含于区域：每个文件卡片落在其社区 Bounds 内。
//  4. 边连通：每条边路由 ≥2 个有限端点。
//
// 说明：M1 文件 = 点（卡片以点为中心），卡片两两不重叠（treemap 打包）与边正交/曲线道路
// 留 M3，故本期不断言卡片零重叠与边正交。返回首个违例，供 graphtest 契约测试消费（fail-closed）。
func Validate(result *Result, opts ValidateOptions) error {
	if result == nil {
		return fmt.Errorf("layout: nil result")
	}
	tol := opts.Tolerance
	if tol < 0 {
		tol = 0
	}

	if err := validateFinite(result); err != nil {
		return err
	}
	if err := validateCommunityNonOverlap(result.Communities, tol); err != nil {
		return err
	}
	if err := validateBlocksInsidePlots(result.Blocks, result.Communities, tol); err != nil {
		return err
	}
	if err := validateEdgeRouteConnectivity(result.EdgeRoutes); err != nil {
		return err
	}
	return nil
}

// validateFinite：所有节点坐标与社区 bounds 必须有限（无 NaN/Inf），否则世界不可有界、
// 瓦片/渲染必崩。
func validateFinite(result *Result) error {
	for id, n := range result.Nodes {
		if !finite(n.X) || !finite(n.Y) {
			return fmt.Errorf("layout: 节点 %s 坐标非有限 (%v,%v)", id, n.X, n.Y)
		}
	}
	for _, c := range result.Communities {
		b := c.Bounds
		if !finite(b.X) || !finite(b.Y) || !finite(b.W) || !finite(b.H) {
			return fmt.Errorf("layout: 社区 %s bounds 非有限 %+v", c.ID, b)
		}
	}
	for _, b := range result.Blocks {
		if !finite(b.Rect.X) || !finite(b.Rect.Y) || !finite(b.Rect.W) || !finite(b.Rect.H) {
			return fmt.Errorf("layout: 卡片 %s rect 非有限 %+v", b.FileID, b.Rect)
		}
	}
	return nil
}

func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }

// validateBlocksInsidePlots：每个文件卡片必须落在其所属社区区域内（容差内）。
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
			return fmt.Errorf("layout: 卡片越出区域 community=%s file=%s rect=%+v plot=%+v",
				b.CommunityID, b.FileID, b.Rect, plot)
		}
	}
	return nil
}

// validateCommunityNonOverlap：社区区域两两不重叠。
func validateCommunityNonOverlap(communities []Community, tol float64) error {
	for i := 0; i < len(communities); i++ {
		for j := i + 1; j < len(communities); j++ {
			a, b := communities[i], communities[j]
			if a.Bounds.W <= 0 || b.Bounds.W <= 0 {
				continue
			}
			if shrink(a.Bounds, tol).overlaps(shrink(b.Bounds, tol)) {
				return fmt.Errorf("layout: 社区区域重叠 %s 与 %s", a.ID, b.ID)
			}
		}
	}
	return nil
}

// validateEdgeRouteConnectivity：每条边路由必须 ≥2 个有限端点（连通——能把两栋楼连起来）。
func validateEdgeRouteConnectivity(routes []EdgeRoute) error {
	for ri := range routes {
		pts := routes[ri].Points
		if len(pts) < 2 {
			return fmt.Errorf("layout: 边路由 %s->%s 折线点数 %d < 2（不连通）",
				routes[ri].SourceID, routes[ri].TargetID, len(pts))
		}
		for i := range pts {
			if !finite(pts[i][0]) || !finite(pts[i][1]) {
				return fmt.Errorf("layout: 边路由 %s->%s 第 %d 点非有限 (%v,%v)",
					routes[ri].SourceID, routes[ri].TargetID, i, pts[i][0], pts[i][1])
			}
		}
	}
	return nil
}

// shrink 把矩形四周内缩 tol（用于容差比较，避免边贴边误判为重叠）。
func shrink(r Rect, tol float64) Rect {
	return Rect{X: r.X + tol, Y: r.Y + tol, W: r.W - 2*tol, H: r.H - 2*tol}
}
