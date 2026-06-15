package graph

import "math"

// powerdiagram.go：加性加权 Voronoi（power diagram / Laguerre 图）—— 把一块矩形域按"种子 + 权重"
// 切成凸胞，胞铺满整域（∪胞 = 域，无缝无叠）。权重大的胞大。用于色块分区（设计 03 切片 1）：
//   文件/符号 = 种子（位置取固化布局中心，PIN 不动），权重迭代调整使胞面积 ∝ LOC。
// 纯几何、确定性（无随机、按下标顺序遍历）。裁剪到任意凹父块在 polyclip.go（SH 凸窗）。
//
// 数学：site i 的 power 胞 = { x : |x-pᵢ|² - wᵢ ≤ |x-pⱼ|² - wⱼ, ∀j }。
// i 对 j 的分界半平面（i 胜出侧）：2(pⱼ-pᵢ)·x ≤ (|pⱼ|²-wⱼ) - (|pᵢ|²-wᵢ)。
// 胞 = 域矩形依次被所有 j 的半平面裁剪（Sutherland–Hodgman 单半平面）。O(n²·顶点)，n 小可忽略。

type wsite struct {
	x, y, w float64
}

// powerCells 计算各 site 的 power 胞（裁到 [minX,minY]×[maxX,maxY] 域矩形）。返回与 sites 同序的环，
// 空胞为 nil。胞铺满整域：∪胞 = 域（每点恰属一胞，边界除外）。
func powerCells(sites []wsite, minX, minY, maxX, maxY float64) [][][2]float64 {
	cells := make([][][2]float64, len(sites))
	for i := range sites {
		poly := [][2]float64{{minX, minY}, {maxX, minY}, {maxX, maxY}, {minX, maxY}}
		si := sites[i]
		for j := range sites {
			if j == i {
				continue
			}
			sj := sites[j]
			a := 2 * (sj.x - si.x)
			b := 2 * (sj.y - si.y)
			c := (sj.x*sj.x + sj.y*sj.y - sj.w) - (si.x*si.x + si.y*si.y - si.w)
			poly = clipHalfPlane(poly, a, b, c)
			if len(poly) == 0 {
				break
			}
		}
		cells[i] = poly
	}
	return cells
}

// clipHalfPlane 用半平面 a·x + b·y ≤ c 裁剪凸多边形（Sutherland–Hodgman 单边），保留 ≤ 侧。
func clipHalfPlane(poly [][2]float64, a, b, c float64) [][2]float64 {
	n := len(poly)
	if n == 0 {
		return poly
	}
	out := make([][2]float64, 0, n+1)
	for i := 0; i < n; i++ {
		cur := poly[i]
		prev := poly[(i-1+n)%n]
		dCur := a*cur[0] + b*cur[1] - c
		dPrev := a*prev[0] + b*prev[1] - c
		curIn := dCur <= 0
		prevIn := dPrev <= 0
		if curIn {
			if !prevIn {
				t := dPrev / (dPrev - dCur)
				out = append(out, [2]float64{prev[0] + t*(cur[0]-prev[0]), prev[1] + t*(cur[1]-prev[1])})
			}
			out = append(out, cur)
		} else if prevIn {
			t := dPrev / (dPrev - dCur)
			out = append(out, [2]float64{prev[0] + t*(cur[0]-prev[0]), prev[1] + t*(cur[1]-prev[1])})
		}
	}
	return out
}

// nearestDist 求 site i 到其它 site 的最近距离（权重夹紧用，防胞吞并邻居/塌没）。
func nearestDist(sites []wsite, i int) float64 {
	best := math.Inf(1)
	for j := range sites {
		if j == i {
			continue
		}
		d := math.Hypot(sites[i].x-sites[j].x, sites[i].y-sites[j].y)
		if d < best {
			best = d
		}
	}
	if math.IsInf(best, 1) {
		return 0
	}
	return best
}

// relaxToTargets 在**固定种子位置**下迭代调整权重，使各胞面积逼近 targets（相对比例）。
// 返回收敛后的 power 胞（域矩形内，未裁父块）。确定性。targets 长度须 == sites。
//
// 半离散最优传输（Aurenhammer 定理）：位置固定时，存在权重向量精确实现任意目标面积（Σtarget=域面积）。
// 这里用稳定的加性梯度迭代逼近：wᵢ += step·(目标面积 - 当前面积)（面积赤字↑→权重↑→胞涨）。step 按
// 胞面积梯度 dA/dw≈周长/(2·邻距) 的反量级取值；每步过松弛 + 取历史最优，权重整体归一（加常数不变性）。
func relaxToTargets(sites []wsite, targets []float64, minX, minY, maxX, maxY float64, iters int, tol float64) [][][2]float64 {
	n := len(sites)
	if n == 0 {
		return nil
	}
	totalT := 0.0
	for _, t := range targets {
		if t > 0 {
			totalT += t
		}
	}
	if totalT <= 0 {
		totalT = float64(n)
		for i := range targets {
			targets[i] = 1
		}
	}
	for i := range sites {
		sites[i].w = 0 // 从普通 Voronoi 起步
	}
	// 步长尺度：把"面积赤字"换成"权重增量(=长度²)"。dA/dw≈周长/(2·邻距)≈O(1)，取平均最近邻距离²作量级，
	// 配过松弛系数 → 稳定收敛不振荡。
	avgND := 0.0
	for i := range sites {
		avgND += nearestDist(sites, i)
	}
	if n > 0 {
		avgND /= float64(n)
	}
	if avgND <= 0 {
		avgND = math.Hypot(maxX-minX, maxY-minY) / float64(n+1)
	}
	step := avgND * avgND * 0.9

	best := [][][2]float64(nil)
	bestErr := math.Inf(1)
	for it := 0; it < iters; it++ {
		cells := powerCells(sites, minX, minY, maxX, maxY)
		areas := make([]float64, n)
		totalA := 0.0
		for i := range cells {
			areas[i] = ringArea(cells[i])
			totalA += areas[i]
		}
		if totalA <= 0 {
			break
		}
		maxErr := 0.0
		for i := range cells {
			want := totalA * targets[i] / totalT
			if e := math.Abs(areas[i]-want) / totalA; e > maxErr {
				maxErr = e
			}
		}
		if maxErr < bestErr {
			bestErr = maxErr
			best = cells
		}
		if maxErr < tol {
			break
		}
		for i := range sites {
			want := totalA * targets[i] / totalT
			sites[i].w += step * (want - areas[i]) / math.Max(totalA, 1e-12) * float64(n)
		}
		minW := math.Inf(1)
		for i := range sites {
			if sites[i].w < minW {
				minW = sites[i].w
			}
		}
		for i := range sites {
			sites[i].w -= minW // 归一（power 图对全体加常数不变）
		}
	}
	if best == nil {
		best = powerCells(sites, minX, minY, maxX, maxY)
	}
	return best
}
