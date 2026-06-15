package graph

// polyclip.go：用 Sutherland–Hodgman 把任意多边形（可凹）裁剪到一个**凸**窗口（设计 03 D3，零依赖）。
// power diagram 的胞是凸的 → 以"父块为 subject、凸胞为窗"跑 SH 即得 `父块 ∩ 胞`（SH 只要求窗凸）。
// 因 power 胞铺满平面，∪(父块∩胞ᵢ) = 父块 → 精确平铺 by construction（无缝、无叠、无碎片）。

// polySignedArea 有向面积（鞋带，CCW 为正）。
func polySignedArea(p [][2]float64) float64 {
	var s float64
	n := len(p)
	for i := 0; i < n; i++ {
		j := (i + 1) % n
		s += p[i][0]*p[j][1] - p[j][0]*p[i][1]
	}
	return s / 2
}

// shClip 把 subject（任意，可凹）裁剪到凸窗 window，返回交集环（空则 nil）。window 自动定向为 CCW。
// 逐窗口边作半平面裁剪（保留 CCW-内侧）：边 p→q，内侧 = { a·x+b·y ≤ c }，a=dy,b=-dx,c=dy·pₓ-dx·pᵧ。
func shClip(subject, window [][2]float64) [][2]float64 {
	if len(window) < 3 || len(subject) < 3 {
		return nil
	}
	win := window
	if polySignedArea(win) < 0 { // 统一 CCW，半平面公式才成立
		win = make([][2]float64, len(window))
		for i := range window {
			win[i] = window[len(window)-1-i]
		}
	}
	out := subject
	n := len(win)
	for i := 0; i < n; i++ {
		p := win[i]
		q := win[(i+1)%n]
		dx := q[0] - p[0]
		dy := q[1] - p[1]
		out = clipHalfPlane(out, dy, -dx, dy*p[0]-dx*p[1])
		if len(out) == 0 {
			return nil
		}
	}
	return out
}
