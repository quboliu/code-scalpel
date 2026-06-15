package graph

import (
	"math"
	"testing"
)

// 确定性种子集（不用随机，便于复现）。
func fixedSites(n int) []wsite {
	pts := [][2]float64{
		{1, 1}, {4, 2}, {7, 1}, {2, 5}, {5, 6}, {8, 5}, {1, 8}, {4, 9}, {7, 8}, {6, 3},
		{3, 3}, {9, 9},
	}
	out := make([]wsite, 0, n)
	for i := 0; i < n && i < len(pts); i++ {
		out = append(out, wsite{x: pts[i][0], y: pts[i][1]})
	}
	return out
}

// 铺满：∪胞 = 域 → Σ胞面积 ≈ 域面积（power 胞无缝无叠）。
func TestPowerCellsTileDomain(t *testing.T) {
	minX, minY, maxX, maxY := 0.0, 0.0, 10.0, 10.0
	domain := (maxX - minX) * (maxY - minY)
	for _, n := range []int{2, 3, 5, 8, 12} {
		sites := fixedSites(n)
		cells := powerCells(sites, minX, minY, maxX, maxY)
		sum := 0.0
		for i, c := range cells {
			if len(c) < 3 {
				t.Fatalf("n=%d site %d 胞退化（顶点 %d）", n, i, len(c))
			}
			sum += ringArea(c)
		}
		if rel := math.Abs(sum-domain) / domain; rel > 1e-6 {
			t.Fatalf("n=%d 铺满失败：Σ胞=%.6f 域=%.6f 相对差=%.2e", n, sum, domain, rel)
		}
	}
}

// 面积 ∝ 目标：调权后各胞面积比例逼近 targets（容忍 ~2%）。
func TestRelaxToTargetsAreaProportional(t *testing.T) {
	minX, minY, maxX, maxY := 0.0, 0.0, 10.0, 10.0
	sites := fixedSites(6)
	targets := []float64{1, 2, 3, 1, 4, 1} // 比例
	cells := relaxToTargets(sites, append([]float64(nil), targets...), minX, minY, maxX, maxY, 200, 0.005)
	if len(cells) != len(sites) {
		t.Fatalf("胞数 %d != site 数 %d", len(cells), len(sites))
	}
	totalA, totalT := 0.0, 0.0
	areas := make([]float64, len(cells))
	for i, c := range cells {
		if len(c) < 3 {
			t.Fatalf("site %d 胞退化", i)
		}
		areas[i] = ringArea(c)
		totalA += areas[i]
		totalT += targets[i]
	}
	// 铺满仍须成立
	domain := (maxX - minX) * (maxY - minY)
	if rel := math.Abs(totalA-domain) / domain; rel > 1e-6 {
		t.Fatalf("调权后铺满破坏：Σ胞=%.4f 域=%.4f", totalA, domain)
	}
	for i := range cells {
		gotFrac := areas[i] / totalA
		wantFrac := targets[i] / totalT
		if d := math.Abs(gotFrac - wantFrac); d > 0.03 {
			t.Errorf("site %d 面积比例 %.4f 偏离目标 %.4f（差 %.4f）", i, gotFrac, wantFrac, d)
		}
	}
}

// 确定性：同输入两次跑结果逐点一致。
func TestPowerCellsDeterministic(t *testing.T) {
	mk := func() [][][2]float64 {
		s := fixedSites(8)
		return relaxToTargets(s, []float64{1, 3, 2, 5, 1, 4, 2, 1}, 0, 0, 10, 10, 100, 0.005)
	}
	a, b := mk(), mk()
	if len(a) != len(b) {
		t.Fatalf("胞数不一致 %d vs %d", len(a), len(b))
	}
	for i := range a {
		if len(a[i]) != len(b[i]) {
			t.Fatalf("site %d 顶点数不一致 %d vs %d", i, len(a[i]), len(b[i]))
		}
		for k := range a[i] {
			if a[i][k] != b[i][k] {
				t.Fatalf("site %d 点 %d 不一致 %v vs %v", i, k, a[i][k], b[i][k])
			}
		}
	}
}

// 单半平面裁剪正确性（裁掉 x>5 的部分）。
func TestClipHalfPlane(t *testing.T) {
	sq := [][2]float64{{0, 0}, {10, 0}, {10, 10}, {0, 10}}
	// 保留 x ≤ 5：a=1,b=0,c=5
	out := clipHalfPlane(sq, 1, 0, 5)
	if a := ringArea(out); math.Abs(a-50) > 1e-9 {
		t.Fatalf("半平面裁剪面积 %.4f 期望 50", a)
	}
}
