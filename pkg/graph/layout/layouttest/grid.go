// Package layouttest 提供测试用的确定性 layout.Layouter（纯 Go 网格摆位，不起子进程），
// 供 maptile / graphtest 等外部测试包脱离真实 forcemap CLI 跑确定性逻辑。真实
// ngraph.forcelayout CLI 的端到端验证在 pkg/graph/layout/forcemap 集成测试 + 骨架测试里。
package layouttest

import (
	"context"
	"math"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

// New 返回一个确定性网格力导向 Layouter：每社区文件排网格 → 局部坐标 + 局部 bbox；社区
// 中心铺到远距网格，使 Go 去重叠打包产出非重叠区域 + 卡片含于区域（满足 layout.Validate）。
func New() layout.Layouter { return gridLayouter{} }

type gridLayouter struct{}

func (gridLayouter) Layout(_ context.Context, g layout.ForceGraph) (*layout.ForceLayout, error) {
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

	out := &layout.ForceLayout{}
	maxSide := 0.0
	for _, comm := range order {
		files := byComm[comm]
		sort.Strings(files)
		n := len(files)
		gcols := int(math.Ceil(math.Sqrt(float64(maxInt(n, 1)))))
		if gcols < 1 {
			gcols = 1
		}
		grows := int(math.Ceil(float64(maxInt(n, 1)) / float64(gcols)))
		for i, f := range files {
			col := i % gcols
			row := i / gcols
			x := pad + cardW/2 + float64(col)*pitchX
			y := pad + cardH/2 + float64(row)*pitchY
			out.Nodes = append(out.Nodes, layout.ForcePositionedNode{ID: f, CommunityID: comm, X: x, Y: y})
		}
		w := float64(gcols-1)*pitchX + cardW + 2*pad
		h := float64(grows-1)*pitchY + cardH + 2*pad
		out.Communities = append(out.Communities, layout.ForceCommunity{ID: comm, W: w, H: h})
		maxSide = math.Max(maxSide, math.Max(w, h))
	}

	macroSpacing := maxSide + gap + 1
	cols := int(math.Ceil(math.Sqrt(float64(maxInt(len(out.Communities), 1)))))
	if cols < 1 {
		cols = 1
	}
	for i := range out.Communities {
		ci := i % cols
		ri := i / cols
		out.Communities[i].CenterX = float64(ci) * macroSpacing
		out.Communities[i].CenterY = float64(ri) * macroSpacing
	}
	return out, nil
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
