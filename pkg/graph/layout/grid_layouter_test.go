package layout

import (
	"context"
	"math"
	"sort"
)

// gridLayouter 是 layout 包内测试用的确定性 Layouter（纯 Go，不起子进程）。它把每个
// 社区的文件排成网格、社区横向排成一行，产出非重叠、正交边、卡片含于容器的几何——
// 满足 Validate 契约，供 Compute/ComputeIncremental 单测脱离 ELK CLI 跑确定性逻辑。
// 真实 ELK CLI 的端到端验证在 pkg/graph/layout/elk 的集成测试里。
type gridLayouter struct{}

func (gridLayouter) Layout(_ context.Context, g LayoutGraph) (*LayoutGeometry, error) {
	geom := &LayoutGeometry{}
	comms := append([]LayoutCommunityInput(nil), g.Communities...)
	sort.Slice(comms, func(i, j int) bool { return comms[i].ID < comms[j].ID })

	gap := g.Params.CommunityGap
	if gap <= 0 {
		gap = 160
	}
	pad := g.Params.CommunityPadding
	if pad <= 0 {
		pad = 48
	}
	cellGap := g.Params.NodeSpacing
	if cellGap <= 0 {
		cellGap = 60
	}

	fileCenter := map[string][2]float64{}
	containerCenter := map[string][2]float64{}
	cursorX := 0.0

	for _, c := range comms {
		files := append([]LayoutNodeInput(nil), c.Files...)
		sort.Slice(files, func(i, j int) bool { return files[i].ID < files[j].ID })
		n := len(files)
		cw, ch := 220.0, 96.0
		if n > 0 {
			if files[0].Width > 0 {
				cw = files[0].Width
			}
			if files[0].Height > 0 {
				ch = files[0].Height
			}
		}
		cols := int(math.Ceil(math.Sqrt(float64(maxIntTest(n, 1)))))
		if cols < 1 {
			cols = 1
		}
		rows := int(math.Ceil(float64(maxIntTest(n, 1)) / float64(cols)))
		contentW := float64(cols)*(cw+cellGap) - cellGap
		contentH := float64(rows)*(ch+cellGap) - cellGap
		containerW := contentW + 2*pad
		containerH := contentH + 2*pad
		if n == 0 {
			containerW, containerH = 2*pad+100, 2*pad+100
		}
		origin := [2]float64{cursorX, 0}
		geom.Containers = append(geom.Containers, LayoutContainer{ID: c.ID, Rect: Rect{X: origin[0], Y: origin[1], W: containerW, H: containerH}})
		containerCenter[c.ID] = [2]float64{origin[0] + containerW/2, origin[1] + containerH/2}

		for i, f := range files {
			col := i % cols
			row := i / cols
			x := origin[0] + pad + float64(col)*(cw+cellGap)
			y := origin[1] + pad + float64(row)*(ch+cellGap)
			geom.Nodes = append(geom.Nodes, LayoutPositionedNode{ID: f.ID, CommunityID: c.ID, Rect: Rect{X: x, Y: y, W: cw, H: ch}})
			fileCenter[f.ID] = [2]float64{x + cw/2, y + ch/2}
		}

		intra := append([]LayoutEdgeInput(nil), c.IntraEdges...)
		sort.Slice(intra, func(i, j int) bool {
			if intra[i].SourceID != intra[j].SourceID {
				return intra[i].SourceID < intra[j].SourceID
			}
			return intra[i].TargetID < intra[j].TargetID
		})
		for _, e := range intra {
			s, ok1 := fileCenter[e.SourceID]
			d, ok2 := fileCenter[e.TargetID]
			if !ok1 || !ok2 {
				continue
			}
			geom.Edges = append(geom.Edges, orthogonalRoute(e, s, d, false, "", ""))
		}
		cursorX += containerW + gap
	}

	inter := append([]LayoutEdgeInput(nil), g.InterEdges...)
	sort.Slice(inter, func(i, j int) bool {
		if inter[i].SourceID != inter[j].SourceID {
			return inter[i].SourceID < inter[j].SourceID
		}
		return inter[i].TargetID < inter[j].TargetID
	})
	for _, e := range inter {
		s, ok1 := containerCenter[e.SourceID]
		d, ok2 := containerCenter[e.TargetID]
		if !ok1 || !ok2 {
			continue
		}
		a, b := e.SourceID, e.TargetID
		if b < a {
			a, b = b, a
		}
		geom.Edges = append(geom.Edges, orthogonalRoute(e, s, d, true, a, b))
	}
	return geom, nil
}

// orthogonalRoute 产一条正交 L 折线（src → 拐点 → dst），端口取端点，箭头取末段方向。
func orthogonalRoute(e LayoutEdgeInput, s, d [2]float64, cross bool, ca, cb string) EdgeRoute {
	var pts [][2]float64
	if s[0] == d[0] || s[1] == d[1] {
		pts = [][2]float64{s, d}
	} else {
		pts = [][2]float64{s, {d[0], s[1]}, d}
	}
	arrow := 0
	if len(pts) >= 2 {
		last := pts[len(pts)-1]
		prev := pts[len(pts)-2]
		dx, dy := last[0]-prev[0], last[1]-prev[1]
		switch {
		case math.Abs(dx) >= math.Abs(dy) && dx > 0:
			arrow = 1
		case math.Abs(dx) >= math.Abs(dy) && dx < 0:
			arrow = 2
		case dy > 0:
			arrow = 3
		case dy < 0:
			arrow = 4
		}
	}
	return EdgeRoute{
		SourceID:       e.SourceID,
		TargetID:       e.TargetID,
		SemanticClass:  e.SemanticClass,
		CrossCommunity: cross,
		Points:         pts,
		SourcePort:     s,
		TargetPort:     d,
		Arrow:          arrow,
		Weight:         e.Weight,
		CommunityA:     ca,
		CommunityB:     cb,
	}
}

func maxIntTest(a, b int) int {
	if a > b {
		return a
	}
	return b
}
