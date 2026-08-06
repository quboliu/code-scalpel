package layout

import (
	"math"
	"sort"
)

// pack.go：宏观社区去重叠打包（ADR 0023 修订三 / M1）。力导向给出的社区中心保留耦合
// 邻近，但社区 bbox 可能交叠。本步以中心为种子做确定性 push-apart（沿最小穿透轴分离，
// 含 CommunityGap 留白），保证社区区域两两不重叠；残留兜底=以质心为锚均匀放大中心直至
// 分离（有限步必收敛）。最后整体平移使世界 min = margin（有界、正坐标）。

const (
	packMaxIter       = 2000
	packMaxExpansions = 64
	packTol           = 1e-6
)

type packBox struct {
	id     string
	w, h   float64
	cx, cy float64
}

// packCommunities 把力导向社区（局部 bbox + 宏观中心）打包成两两不重叠的世界区域。
// 返回 commID -> 区域世界矩形（左上角 + 宽高）。
func packCommunities(communities []ForceCommunity, opts Options) map[string]Rect {
	opts = opts.withDefaults()
	out := map[string]Rect{}
	if len(communities) == 0 {
		return out
	}

	minW := opts.FileWidth + 2*opts.CommunityPadding
	minH := opts.FileHeight + 2*opts.CommunityPadding
	boxes := make([]packBox, 0, len(communities))
	for _, c := range communities {
		w, h := c.W, c.H
		if w < minW {
			w = minW
		}
		if h < minH {
			h = minH
		}
		boxes = append(boxes, packBox{id: c.ID, w: w, h: h, cx: c.CenterX, cy: c.CenterY})
	}
	sort.Slice(boxes, func(i, j int) bool { return boxes[i].id < boxes[j].id })

	// 去重合中心（确定性微扰，保证 push-apart 有可分方向）。
	seen := map[[2]float64]bool{}
	for i := range boxes {
		key := [2]float64{boxes[i].cx, boxes[i].cy}
		for seen[key] {
			boxes[i].cx += float64(i+1) * 1.7
			boxes[i].cy += float64(i+1) * 1.3
			key = [2]float64{boxes[i].cx, boxes[i].cy}
		}
		seen[key] = true
	}

	gap := opts.CommunityGap
	for it := 0; it < packMaxIter; it++ {
		if !separateOnce(boxes, gap) {
			break
		}
	}
	// 硬兜底：若仍有重叠，均匀放大中心后再分离，必收敛。
	for exp := 0; exp < packMaxExpansions && anyOverlap(boxes, gap); exp++ {
		expandCenters(boxes, 1.3)
		for it := 0; it < packMaxIter; it++ {
			if !separateOnce(boxes, gap) {
				break
			}
		}
	}
	// 压实：把社区朝质心拉近到 gap 允许的极限，填掉空隙、把离群城区收回主体，
	// 同时保持不重叠（贪心 + 确定性，按 id 序）。让世界紧凑、像一座城而非散点。
	compactCommunities(boxes, gap)

	// 平移到正坐标（min = margin）。
	minX, minY := math.Inf(1), math.Inf(1)
	for _, b := range boxes {
		minX = math.Min(minX, b.cx-b.w/2)
		minY = math.Min(minY, b.cy-b.h/2)
	}
	margin := gap
	for _, b := range boxes {
		out[b.id] = Rect{
			X: b.cx - b.w/2 - minX + margin,
			Y: b.cy - b.h/2 - minY + margin,
			W: b.w,
			H: b.h,
		}
	}
	return out
}

// separateOnce 跑一遍两两分离（沿最小穿透轴推开），返回本遍是否有移动。inflated 宽高
// = w+gap，使分离后明文矩形间留白 ≥ gap。确定性：boxes 已按 id 排序，平局 sign 取定。
func separateOnce(boxes []packBox, gap float64) bool {
	moved := false
	for i := 0; i < len(boxes); i++ {
		for j := i + 1; j < len(boxes); j++ {
			bi, bj := &boxes[i], &boxes[j]
			halfWi, halfHi := bi.w/2+gap/2, bi.h/2+gap/2
			halfWj, halfHj := bj.w/2+gap/2, bj.h/2+gap/2
			dx := bj.cx - bi.cx
			dy := bj.cy - bi.cy
			ox := (halfWi + halfWj) - math.Abs(dx)
			oy := (halfHi + halfHj) - math.Abs(dy)
			if ox <= packTol || oy <= packTol {
				continue // 不重叠
			}
			moved = true
			if ox <= oy {
				push := ox/2 + packTol
				sign := 1.0
				if dx < 0 {
					sign = -1.0
				}
				bi.cx -= sign * push
				bj.cx += sign * push
			} else {
				push := oy/2 + packTol
				sign := 1.0
				if dy < 0 {
					sign = -1.0
				}
				bi.cy -= sign * push
				bj.cy += sign * push
			}
		}
	}
	return moved
}

// compactCommunities 贪心压实：每轮把每个社区朝全局质心移动（试多档步长，取最大不致
// 重叠者），填掉空隙、把离群城区收回主体。确定性（按 id 序 + 固定步长档 + 固定轮数），
// 保持两两不重叠。无可移动即提前收敛。
func compactCommunities(boxes []packBox, gap float64) {
	if len(boxes) < 2 {
		return
	}
	steps := []float64{0.25, 0.12, 0.05}
	for round := 0; round < 300; round++ {
		var sx, sy float64
		for _, b := range boxes {
			sx += b.cx
			sy += b.cy
		}
		cx, cy := sx/float64(len(boxes)), sy/float64(len(boxes))
		moved := false
		for i := range boxes {
			dx := cx - boxes[i].cx
			dy := cy - boxes[i].cy
			if math.Hypot(dx, dy) < 1 {
				continue
			}
			origX, origY := boxes[i].cx, boxes[i].cy
			for _, s := range steps {
				boxes[i].cx = origX + dx*s
				boxes[i].cy = origY + dy*s
				if boxOverlapsAny(boxes, i, gap) {
					boxes[i].cx, boxes[i].cy = origX, origY
					continue
				}
				moved = true
				break
			}
		}
		if !moved {
			break
		}
	}
}

// boxOverlapsAny 判定 boxes[i] 是否与任一其他 box 重叠（gap 留白内）。
func boxOverlapsAny(boxes []packBox, i int, gap float64) bool {
	bi := boxes[i]
	for j := range boxes {
		if j == i {
			continue
		}
		bj := boxes[j]
		ox := (bi.w/2 + bj.w/2 + gap) - math.Abs(bj.cx-bi.cx)
		oy := (bi.h/2 + bj.h/2 + gap) - math.Abs(bj.cy-bi.cy)
		if ox > packTol && oy > packTol {
			return true
		}
	}
	return false
}

func anyOverlap(boxes []packBox, gap float64) bool {
	for i := 0; i < len(boxes); i++ {
		for j := i + 1; j < len(boxes); j++ {
			bi, bj := boxes[i], boxes[j]
			ox := (bi.w/2 + bj.w/2 + gap) - math.Abs(bj.cx-bi.cx)
			oy := (bi.h/2 + bj.h/2 + gap) - math.Abs(bj.cy-bi.cy)
			if ox > packTol && oy > packTol {
				return true
			}
		}
	}
	return false
}

// expandCenters 以质心为锚把所有中心均匀放大 factor 倍（尺寸不变 → 间距拉大）。
func expandCenters(boxes []packBox, factor float64) {
	if len(boxes) == 0 {
		return
	}
	var sx, sy float64
	for _, b := range boxes {
		sx += b.cx
		sy += b.cy
	}
	cx, cy := sx/float64(len(boxes)), sy/float64(len(boxes))
	for i := range boxes {
		boxes[i].cx = cx + (boxes[i].cx-cx)*factor
		boxes[i].cy = cy + (boxes[i].cy-cy)*factor
	}
}
