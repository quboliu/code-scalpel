package graph

import (
	"math"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// map_layout.go：房间级几何小工具。
// 文件内符号排布已改为「容器聚合 + 嵌套 treemap」（map_symbol_layout.go），原"按调用关系分层"
// 的 layeredLayout 已废弃删除（多数文件无密集内调 → 退化等大网格矩阵，丑）。这里只保留正交折线
// 兜底路由，供楼内关系边在街道网格路由器不可用时不丢边。

// routeOrthogonal 求 u→v 的正交折线（Manhattan）：前向 = u 中心 → u 底 → 中线 → v 顶 → v 中心；
// 回边/同层 = u 中心 → u 顶 → 绕上 → v 底 → v 中心。中心接入段属于同一套 RoadSegment，
// 深缩放点击符号时路网必须贴到徽章中心。
func routeOrthogonal(u, v layout.Rect) [][2]float64 {
	ux := u.CenterX()
	vx := v.CenterX()
	if v.Y >= u.Bottom()-1e-6 { // 前向：v 在 u 下方
		midY := (u.Bottom() + v.Y) / 2
		return dedupPoly([][2]float64{{ux, u.CenterY()}, {ux, u.Bottom()}, {ux, midY}, {vx, midY}, {vx, v.Y}, {vx, v.CenterY()}})
	}
	// 回边/同层：从 u 顶绕到 v 底。
	midY := math.Min(u.Y, v.Bottom()) - math.Max(u.H, v.H)*0.45
	return dedupPoly([][2]float64{{ux, u.CenterY()}, {ux, u.Y}, {ux, midY}, {vx, midY}, {vx, v.Bottom()}, {vx, v.CenterY()}})
}
