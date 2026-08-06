// Package skeleton 是 M1 布局地基的「裸骨架」验收门（ADR 0023 修订三 / M1）。
//
// 它用 dogfood 真实数据（本仓 Go 源：每文件 = 楼，包内链边 + 真实 import 跨包边）跑完整
// 布局管线（layout.Compute + 真实 forcemap CLI 子进程），把算出的几何画成裸骨架 PNG
// （节点 = 小点按簇着色 + 边 = 细灰线 + 区 = 淡色凸包），供人（Fable）判定是否一张合理地图。
// 同时打印自检采样（世界 bounds / 区数 / 区标签样例 / 节点数 / 确定性 / 社区不重叠）。
//
// 默认 t.Skip（gated，CI 不跑）。本地运行：
//
//	GRAPH_LAYOUT_FORCEMAP_SCRIPT=deployments/docker/layout-forcemap/index.js \
//	LAYOUT_SKELETON_OUT=/abs/path/skeleton.png \
//	go test -v -run TestSkeleton ./pkg/graph/layout/skeleton/
package skeleton

import (
	"bufio"
	"context"
	"crypto/sha256"
	"fmt"
	"go/parser"
	"go/token"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout/forcemap"
)

func TestSkeleton(t *testing.T) {
	out := os.Getenv("LAYOUT_SKELETON_OUT")
	if out == "" {
		t.Skip("set LAYOUT_SKELETON_OUT=/abs/skeleton.png (+ GRAPH_LAYOUT_FORCEMAP_SCRIPT) to render the M1 skeleton")
	}
	repo := os.Getenv("LAYOUT_SKELETON_REPO")
	if repo == "" {
		var err error
		repo, err = findRepoRoot()
		if err != nil {
			t.Fatalf("find repo root: %v", err)
		}
	}
	script := os.Getenv("GRAPH_LAYOUT_FORCEMAP_SCRIPT")
	if script == "" {
		script = filepath.Join(repo, "deployments/docker/layout-forcemap/index.js")
	}

	g, modPath, deletedIDs := buildDogfoodGraph(t, repo)
	t.Logf("dogfood graph: %d nodes %d edges (module %s; 含符号 + Deleted，模拟真实 Neo4j)", len(g.Nodes), len(g.Edges), modPath)

	layouter := forcemap.New(forcemap.Config{ScriptPath: script})
	opts := layout.Options{}

	res, err := layout.Compute(context.Background(), g, layouter, opts)
	if err != nil {
		t.Fatalf("layout.Compute (real forcemap CLI): %v", err)
	}

	// 契约断言（fail-closed）：有限 + 社区不重叠 + 卡片含于区域 + 边连通。
	if err := layout.Validate(res, layout.ValidateOptions{Tolerance: 1e-6}); err != nil {
		t.Fatalf("layout contract violated on dogfood: %v", err)
	}

	// 文件级粒度断言（M1 修复）：只摆 file/区，无 level3 符号；Deleted 不定位。
	for id, n := range res.Nodes {
		if n.Level == layout.LevelSymbol {
			t.Fatalf("符号 %s 被定位（level3），文件级修复后应为 0", id)
		}
	}
	for _, id := range deletedIDs {
		if _, ok := res.Nodes[id]; ok {
			t.Fatalf("Deleted 节点 %s 被定位（应排除）", id)
		}
	}

	// 确定性：跑 3 次，节点坐标哈希必须一致。
	h0 := coordHash(res)
	for i := 1; i < 3; i++ {
		r, err := layout.Compute(context.Background(), g, layouter, opts)
		if err != nil {
			t.Fatalf("determinism run %d: %v", i, err)
		}
		if coordHash(r) != h0 {
			t.Fatalf("non-deterministic: run %d coord hash differs from run 0", i)
		}
	}

	printSelfCheck(t, res)

	if err := drawSkeleton(res, out); err != nil {
		t.Fatalf("draw skeleton: %v", err)
	}
	t.Logf("skeleton PNG written: %s", out)
}

// ---- dogfood 文件图（本仓 Go 源）----

func buildDogfoodGraph(t *testing.T, repo string) (layout.Graph, string, []string) {
	t.Helper()
	modPath := readModulePath(t, repo)

	skipDirs := map[string]bool{
		".git": true, "node_modules": true, "vendor": true, "web": true,
		"reference": true, "deployments": true, ".claude": true, "testdata": true,
		"dist": true, ".next": true,
	}
	// dir -> sorted files
	dirFiles := map[string][]string{}
	fileImports := map[string][]string{} // relFile -> imported package paths

	fset := token.NewFileSet()
	err := filepath.Walk(repo, func(p string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}
		if info.IsDir() {
			if skipDirs[info.Name()] {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(p, ".go") || strings.HasSuffix(p, "_test.go") {
			return nil
		}
		rel, e := filepath.Rel(repo, p)
		if e != nil {
			return nil
		}
		dir := filepath.Dir(rel)
		dirFiles[dir] = append(dirFiles[dir], rel)
		af, e := parser.ParseFile(fset, p, nil, parser.ImportsOnly)
		if e != nil {
			return nil
		}
		var imps []string
		for _, im := range af.Imports {
			path := strings.Trim(im.Path.Value, `"`)
			if strings.HasPrefix(path, modPath) {
				imps = append(imps, path)
			}
		}
		fileImports[rel] = imps
		return nil
	})
	if err != nil {
		t.Fatalf("walk repo: %v", err)
	}

	// 包代表文件（每包排序后首个），供跨包 import 边落点。
	repFile := map[string]string{} // internalDir -> repr rel file
	for dir, files := range dirFiles {
		sort.Strings(files)
		dirFiles[dir] = files
		repFile[dir] = files[0]
	}

	var nodes []layout.Node
	var edges []layout.Edge
	dirs := make([]string, 0, len(dirFiles))
	for dir := range dirFiles {
		dirs = append(dirs, dir)
	}
	sort.Strings(dirs)
	for _, dir := range dirs {
		files := dirFiles[dir]
		for _, rel := range files {
			fileNodeID := "file:" + rel
			nodes = append(nodes, layout.Node{
				ID:        fileNodeID,
				Kind:      layout.KindFile,
				Name:      filepath.Base(rel),
				FileID:    rel,
				FilePath:  rel,
				PackageID: dir,
			})
			// 模拟真实 Neo4j：每文件挂 2 个符号，file 属性为空（FileID/FilePath 留空），
			// 经 DECLARES 结构边归属到文件。旧 buildFileGraph 会把它们各自当楼喂爆布局；
			// 文件级修复后符号不成楼、不定位（验证 fixture 能复现旧 bug 并转绿）。
			for s := 0; s < 2; s++ {
				symID := fmt.Sprintf("sym:%s#%d", rel, s)
				nodes = append(nodes, layout.Node{ID: symID, Kind: layout.KindFunction, Name: symID, QualifiedName: dir + "." + symID})
				edges = append(edges, layout.Edge{SourceID: fileNodeID, TargetID: symID, Kind: "DECLARES", Weight: 1})
			}
		}
		// 包内星形边（每文件连到包代表文件 → 强内聚，Louvain 不拆包，逼近真实稠密耦合）。
		for i := 1; i < len(files); i++ {
			edges = append(edges, layout.Edge{SourceID: "file:" + files[i], TargetID: "file:" + files[0], Kind: "CONTAINS", Weight: 2})
		}
	}
	// 跨包 import 边（真实结构耦合）。
	for _, dir := range dirs {
		for _, rel := range dirFiles[dir] {
			for _, imp := range fileImports[rel] {
				internalDir := strings.TrimPrefix(imp, modPath)
				internalDir = strings.TrimPrefix(internalDir, "/")
				if internalDir == "" {
					continue
				}
				rep, ok := repFile[internalDir]
				if !ok || rep == rel {
					continue
				}
				edges = append(edges, layout.Edge{SourceID: "file:" + rel, TargetID: "file:" + rep, Kind: "CALLS", Weight: 1})
			}
		}
	}

	// Deleted 墓碑（模拟真实 Neo4j）：5 个 Deleted 文件 + 符号，布局必须排除（不定位）。
	var deletedIDs []string
	for i := 0; i < 5; i++ {
		dfRel := fmt.Sprintf("deleted/d_%d.go", i)
		dfID := "file:" + dfRel
		nodes = append(nodes, layout.Node{ID: dfID, Kind: layout.KindFile, Name: filepath.Base(dfRel), FileID: dfRel, FilePath: dfRel, PackageID: "deleted", Deleted: true})
		dsID := fmt.Sprintf("sym:deleted#%d", i)
		nodes = append(nodes, layout.Node{ID: dsID, Kind: layout.KindMethod, Name: dsID, Deleted: true})
		edges = append(edges, layout.Edge{SourceID: dfID, TargetID: dsID, Kind: "DECLARES", Weight: 1})
		deletedIDs = append(deletedIDs, dfID, dsID)
	}

	return layout.Graph{Nodes: nodes, Edges: edges}, modPath, deletedIDs
}

func readModulePath(t *testing.T, repo string) string {
	t.Helper()
	f, err := os.Open(filepath.Join(repo, "go.mod"))
	if err != nil {
		t.Fatalf("open go.mod: %v", err)
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if strings.HasPrefix(line, "module ") {
			return strings.TrimSpace(strings.TrimPrefix(line, "module "))
		}
	}
	t.Fatal("module path not found in go.mod")
	return ""
}

func findRepoRoot() (string, error) {
	d, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		if _, err := os.Stat(filepath.Join(d, "go.mod")); err == nil {
			return d, nil
		}
		parent := filepath.Dir(d)
		if parent == d {
			return "", fmt.Errorf("go.mod not found upward from cwd")
		}
		d = parent
	}
}

// ---- 自检采样 ----

func printSelfCheck(t *testing.T, res *layout.Result) {
	t.Helper()
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	for _, c := range res.Communities {
		b := c.Bounds
		minX = math.Min(minX, b.X)
		minY = math.Min(minY, b.Y)
		maxX = math.Max(maxX, b.Right())
		maxY = math.Max(maxY, b.Bottom())
	}
	t.Logf("[self-check] world bounds: [%.0f,%.0f] .. [%.0f,%.0f]  (size %.0f x %.0f)",
		minX, minY, maxX, maxY, maxX-minX, maxY-minY)
	t.Logf("[self-check] communities(regions): %d", len(res.Communities))
	t.Logf("[self-check] nodes positioned: %d  files: %d  packages: %d  edge routes: %d",
		len(res.Nodes), res.Stats.FileCount, res.Stats.PackageCount, len(res.EdgeRoutes))

	// level 分布（应只有 level2 文件 + level0 区，无 level3 符号）。
	var lvFile, lvCommunity, lvSymbol int
	for _, n := range res.Nodes {
		switch n.Level {
		case layout.LevelFile:
			lvFile++
		case layout.LevelCommunity:
			lvCommunity++
		case layout.LevelSymbol:
			lvSymbol++
		}
	}
	t.Logf("[self-check] level 分布: file(level2)=%d  community(level0)=%d  symbol(level3)=%d (期望 symbol=0)",
		lvFile, lvCommunity, lvSymbol)

	// 区标签样例（主导包，应是包名如 pkg/api，不是类名）：取最大 8 个社区。
	type cl struct {
		id    string
		label string
		n     int
	}
	cls := make([]cl, 0, len(res.Communities))
	for _, c := range res.Communities {
		label := ""
		if len(c.PackageIDs) > 0 {
			label = c.PackageIDs[0]
		}
		cls = append(cls, cl{c.ID, label, c.NodeCount})
	}
	sort.Slice(cls, func(i, j int) bool { return cls[i].n > cls[j].n })
	limit := 10
	if limit > len(cls) {
		limit = len(cls)
	}
	for i := 0; i < limit; i++ {
		t.Logf("[self-check] region %s  label=%q  nodes=%d", cls[i].id, cls[i].label, cls[i].n)
	}

	// 社区不重叠抽检（已由 Validate 保证，这里再报一行）。
	overlaps := 0
	cs := res.Communities
	for i := 0; i < len(cs); i++ {
		for j := i + 1; j < len(cs); j++ {
			if rectOverlap(cs[i].Bounds, cs[j].Bounds) {
				overlaps++
			}
		}
	}
	t.Logf("[self-check] community region overlaps: %d (expect 0)", overlaps)

	cross := 0
	for i := range res.EdgeRoutes {
		if res.EdgeRoutes[i].CrossCommunity {
			cross++
		}
	}
	t.Logf("[self-check] cross-community edges (highways): %d / %d", cross, len(res.EdgeRoutes))
}

func rectOverlap(a, b layout.Rect) bool {
	return a.X < b.X+b.W && b.X < a.X+a.W && a.Y < b.Y+b.H && b.Y < a.Y+a.H
}

func coordHash(res *layout.Result) string {
	ids := make([]string, 0, len(res.Nodes))
	for id := range res.Nodes {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	h := sha256.New()
	for _, id := range ids {
		n := res.Nodes[id]
		fmt.Fprintf(h, "%s|%.4f|%.4f|%s\n", id, n.X, n.Y, n.CommunityID)
	}
	return fmt.Sprintf("%x", h.Sum(nil))
}

// ---- 裸骨架 PNG（stdlib，无第三方依赖）----

const (
	canvasW = 2400
	canvasH = 1600
	margin  = 60
)

func drawSkeleton(res *layout.Result, outPath string) error {
	img := image.NewRGBA(image.Rect(0, 0, canvasW, canvasH))
	// 亮底（首页基调亮调原则）。
	fillBackground(img, color.RGBA{248, 249, 251, 255})

	// 世界 bounds（社区区域 + 节点点）。
	minX, minY := math.Inf(1), math.Inf(1)
	maxX, maxY := math.Inf(-1), math.Inf(-1)
	upd := func(x, y float64) {
		minX, minY = math.Min(minX, x), math.Min(minY, y)
		maxX, maxY = math.Max(maxX, x), math.Max(maxY, y)
	}
	for _, c := range res.Communities {
		upd(c.Bounds.X, c.Bounds.Y)
		upd(c.Bounds.Right(), c.Bounds.Bottom())
	}
	for _, n := range res.Nodes {
		upd(n.X, n.Y)
	}
	if math.IsInf(minX, 1) {
		minX, minY, maxX, maxY = 0, 0, 1, 1
	}
	wW, wH := maxX-minX, maxY-minY
	if wW <= 0 {
		wW = 1
	}
	if wH <= 0 {
		wH = 1
	}
	scale := math.Min(float64(canvasW-2*margin)/wW, float64(canvasH-2*margin)/wH)
	// 居中：世界长宽比与画布不同则把内容居中，避免空白堆在一侧（绘制 cosmetic，不改布局）。
	offX := (float64(canvasW) - wW*scale) / 2
	offY := (float64(canvasH) - wH*scale) / 2
	tx := func(x float64) int { return int(offX + (x-minX)*scale) }
	ty := func(y float64) int { return int(offY + (y-minY)*scale) }

	// 社区调色板。
	commIndex := map[string]int{}
	comms := make([]string, 0, len(res.Communities))
	for _, c := range res.Communities {
		comms = append(comms, c.ID)
	}
	sort.Strings(comms)
	for i, id := range comms {
		commIndex[id] = i
	}
	commByID := map[string]layout.Community{}
	for _, c := range res.Communities {
		commByID[c.ID] = c
	}
	palette := makePalette(len(comms))
	colOf := func(commID string) color.RGBA {
		if i, ok := commIndex[commID]; ok {
			return palette[i]
		}
		return color.RGBA{120, 120, 120, 255}
	}

	// 1) 区 = 节点凸包淡色填充 + 轮廓。
	pointsByComm := map[string][][2]int{}
	for _, n := range res.Nodes {
		if n.Level == layout.LevelSymbol {
			continue
		}
		pointsByComm[n.CommunityID] = append(pointsByComm[n.CommunityID], [2]int{tx(n.X), ty(n.Y)})
	}
	for _, id := range comms {
		pts := pointsByComm[id]
		base := colOf(id)
		hull := convexHull(pts)
		if len(hull) >= 3 {
			fillPolygon(img, hull, base, 0.28)
			drawPolygon(img, hull, base, 1)
		} else {
			// 退化区（<3 点）：画其 bounds 矩形淡填。
			if c, ok := commByID[id]; ok && c.Bounds.W > 0 {
				r := image.Rect(tx(c.Bounds.X), ty(c.Bounds.Y), tx(c.Bounds.Right()), ty(c.Bounds.Bottom()))
				fillRectBlend(img, r, base, 0.16)
			}
		}
	}

	// 2) 边 = 细线（社区内浅灰，社区间深一点当高速）。
	for i := range res.EdgeRoutes {
		e := &res.EdgeRoutes[i]
		if len(e.Points) < 2 {
			continue
		}
		var c color.RGBA
		if e.CrossCommunity {
			c = color.RGBA{170, 120, 90, 38} // 高速：暖灰（很淡，避免毛线团盖住城区）
		} else {
			c = color.RGBA{120, 130, 145, 30} // 街道：冷浅灰（很淡）
		}
		for k := 0; k+1 < len(e.Points); k++ {
			drawLine(img, tx(e.Points[k][0]), ty(e.Points[k][1]), tx(e.Points[k+1][0]), ty(e.Points[k+1][1]), c)
		}
	}

	// 3) 楼 = 文件点（按簇着色小方块）。
	for _, n := range res.Nodes {
		if n.Level == layout.LevelSymbol {
			continue
		}
		c := colOf(n.CommunityID)
		c.A = 255
		fillSquare(img, tx(n.X), ty(n.Y), 2, c)
	}

	f, err := os.Create(outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	if err := png.Encode(w, img); err != nil {
		return err
	}
	return w.Flush()
}

// ---- 绘图原语（stdlib）----

func fillBackground(img *image.RGBA, c color.RGBA) {
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			img.SetRGBA(x, y, c)
		}
	}
}

func blend(dst, src color.RGBA, alpha float64) color.RGBA {
	return color.RGBA{
		R: uint8(float64(src.R)*alpha + float64(dst.R)*(1-alpha)),
		G: uint8(float64(src.G)*alpha + float64(dst.G)*(1-alpha)),
		B: uint8(float64(src.B)*alpha + float64(dst.B)*(1-alpha)),
		A: 255,
	}
}

func blendPixel(img *image.RGBA, x, y int, src color.RGBA, alpha float64) {
	if x < 0 || y < 0 || x >= canvasW || y >= canvasH {
		return
	}
	dst := img.RGBAAt(x, y)
	img.SetRGBA(x, y, blend(dst, src, alpha))
}

func fillSquare(img *image.RGBA, cx, cy, r int, c color.RGBA) {
	for y := cy - r; y <= cy+r; y++ {
		for x := cx - r; x <= cx+r; x++ {
			if x >= 0 && y >= 0 && x < canvasW && y < canvasH {
				img.SetRGBA(x, y, c)
			}
		}
	}
}

func fillRectBlend(img *image.RGBA, r image.Rectangle, c color.RGBA, alpha float64) {
	for y := r.Min.Y; y < r.Max.Y; y++ {
		for x := r.Min.X; x < r.Max.X; x++ {
			blendPixel(img, x, y, c, alpha)
		}
	}
}

// drawLine：Bresenham。
func drawLine(img *image.RGBA, x0, y0, x1, y1 int, c color.RGBA) {
	dx := abs(x1 - x0)
	dy := -abs(y1 - y0)
	sx := 1
	if x0 > x1 {
		sx = -1
	}
	sy := 1
	if y0 > y1 {
		sy = -1
	}
	err := dx + dy
	a := float64(c.A) / 255
	for {
		blendPixel(img, x0, y0, color.RGBA{c.R, c.G, c.B, 255}, a)
		if x0 == x1 && y0 == y1 {
			break
		}
		e2 := 2 * err
		if e2 >= dy {
			err += dy
			x0 += sx
		}
		if e2 <= dx {
			err += dx
			y0 += sy
		}
	}
}

func drawPolygon(img *image.RGBA, pts [][2]int, c color.RGBA, _ int) {
	for i := 0; i < len(pts); i++ {
		j := (i + 1) % len(pts)
		drawLine(img, pts[i][0], pts[i][1], pts[j][0], pts[j][1], color.RGBA{c.R, c.G, c.B, 200})
	}
}

// fillPolygon：扫描线填充（凸/简单多边形），alpha 混合。
func fillPolygon(img *image.RGBA, pts [][2]int, c color.RGBA, alpha float64) {
	minY, maxY := math.MaxInt32, math.MinInt32
	for _, p := range pts {
		if p[1] < minY {
			minY = p[1]
		}
		if p[1] > maxY {
			maxY = p[1]
		}
	}
	if minY < 0 {
		minY = 0
	}
	if maxY >= canvasH {
		maxY = canvasH - 1
	}
	for y := minY; y <= maxY; y++ {
		var xs []float64
		for i := 0; i < len(pts); i++ {
			j := (i + 1) % len(pts)
			y0, y1 := pts[i][1], pts[j][1]
			x0, x1 := pts[i][0], pts[j][0]
			if (y0 <= y && y1 > y) || (y1 <= y && y0 > y) {
				t := float64(y-y0) / float64(y1-y0)
				xs = append(xs, float64(x0)+t*float64(x1-x0))
			}
		}
		sort.Float64s(xs)
		for k := 0; k+1 < len(xs); k += 2 {
			xa := int(math.Ceil(xs[k]))
			xb := int(math.Floor(xs[k+1]))
			for x := xa; x <= xb; x++ {
				blendPixel(img, x, y, c, alpha)
			}
		}
	}
}

// convexHull：Andrew monotone chain。
func convexHull(pts [][2]int) [][2]int {
	if len(pts) < 3 {
		return pts
	}
	p := make([][2]int, len(pts))
	copy(p, pts)
	sort.Slice(p, func(i, j int) bool {
		if p[i][0] != p[j][0] {
			return p[i][0] < p[j][0]
		}
		return p[i][1] < p[j][1]
	})
	cross := func(o, a, b [2]int) int {
		return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
	}
	var lower, upper [][2]int
	for _, pt := range p {
		for len(lower) >= 2 && cross(lower[len(lower)-2], lower[len(lower)-1], pt) <= 0 {
			lower = lower[:len(lower)-1]
		}
		lower = append(lower, pt)
	}
	for i := len(p) - 1; i >= 0; i-- {
		pt := p[i]
		for len(upper) >= 2 && cross(upper[len(upper)-2], upper[len(upper)-1], pt) <= 0 {
			upper = upper[:len(upper)-1]
		}
		upper = append(upper, pt)
	}
	hull := append(lower[:len(lower)-1], upper[:len(upper)-1]...)
	return hull
}

func makePalette(n int) []color.RGBA {
	if n <= 0 {
		n = 1
	}
	out := make([]color.RGBA, n)
	for i := 0; i < n; i++ {
		h := math.Mod(float64(i)*0.61803398875, 1.0)
		out[i] = hsv(h, 0.62, 0.85)
	}
	return out
}

func hsv(h, s, v float64) color.RGBA {
	i := int(h * 6)
	f := h*6 - float64(i)
	p := v * (1 - s)
	q := v * (1 - f*s)
	t := v * (1 - (1-f)*s)
	var r, g, b float64
	switch i % 6 {
	case 0:
		r, g, b = v, t, p
	case 1:
		r, g, b = q, v, p
	case 2:
		r, g, b = p, v, t
	case 3:
		r, g, b = p, q, v
	case 4:
		r, g, b = t, p, v
	default:
		r, g, b = v, p, q
	}
	return color.RGBA{uint8(r * 255), uint8(g * 255), uint8(b * 255), 255}
}

func abs(x int) int {
	if x < 0 {
		return -x
	}
	return x
}
