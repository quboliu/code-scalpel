package layout

import (
	"context"
	"math"
	"sort"
)

// gridLayouter 是 layout 包内测试用的确定性 Layouter（纯 Go，不起子进程）。它实现新的
// 力导向接口：每社区把文件排成网格 → 局部坐标 + 局部 bbox；社区中心拉到远距网格，使 Go
// 去重叠打包（pack.go）几乎是 no-op、产出非重叠区域 + 卡片含于区域，满足 Validate 契约。
// 供 Compute/ComputeIncremental 单测脱离真实 forcemap CLI 跑确定性逻辑。真实 ngraph
// CLI 的端到端验证在 pkg/graph/layout/forcemap 的集成测试 + 骨架测试里。
type gridLayouter struct{}

func (gridLayouter) Layout(_ context.Context, g ForceGraph) (*ForceLayout, error) {
	return gridForceLayout(g), nil
}

// gridForceLayout 是两处 fake（包内 + layouttest）共用的确定性网格摆位逻辑。
func gridForceLayout(g ForceGraph) *ForceLayout {
	cardW, cardH, pad := g.Params.CardW, g.Params.CardH, g.Params.Padding
	if cardW <= 0 {
		cardW = 220
	}
	if cardH <= 0 {
		cardH = 96
	}
	if pad <= 0 {
		pad = 64
	}
	gap := g.Params.CommunityGap
	if gap <= 0 {
		gap = 240
	}
	pitchX, pitchY := cardW*1.6, cardH*1.6

	byComm := map[string][]string{}
	order := make([]string, 0)
	for _, n := range g.Nodes {
		if _, ok := byComm[n.CommunityID]; !ok {
			order = append(order, n.CommunityID)
		}
		byComm[n.CommunityID] = append(byComm[n.CommunityID], n.ID)
	}
	sort.Strings(order)

	out := &ForceLayout{}
	maxSide := 0.0
	for _, comm := range order {
		files := byComm[comm]
		sort.Strings(files)
		n := len(files)
		gcols := int(math.Ceil(math.Sqrt(float64(maxIntFake(n, 1)))))
		if gcols < 1 {
			gcols = 1
		}
		grows := int(math.Ceil(float64(maxIntFake(n, 1)) / float64(gcols)))
		for i, f := range files {
			col := i % gcols
			row := i / gcols
			x := pad + cardW/2 + float64(col)*pitchX
			y := pad + cardH/2 + float64(row)*pitchY
			out.Nodes = append(out.Nodes, ForcePositionedNode{ID: f, CommunityID: comm, X: x, Y: y})
		}
		w := float64(gcols-1)*pitchX + cardW + 2*pad
		h := float64(grows-1)*pitchY + cardH + 2*pad
		out.Communities = append(out.Communities, ForceCommunity{ID: comm, W: w, H: h})
		maxSide = math.Max(maxSide, math.Max(w, h))
	}

	// 社区中心铺到远距网格（间距 > 最大社区尺寸 + gap），保证打包无需挤压、确定性。
	macroSpacing := maxSide + gap + 1
	cols := int(math.Ceil(math.Sqrt(float64(maxIntFake(len(out.Communities), 1)))))
	if cols < 1 {
		cols = 1
	}
	for i := range out.Communities {
		ci := i % cols
		ri := i / cols
		out.Communities[i].CenterX = float64(ci) * macroSpacing
		out.Communities[i].CenterY = float64(ri) * macroSpacing
	}
	return out
}

func maxIntFake(a, b int) int {
	if a > b {
		return a
	}
	return b
}
