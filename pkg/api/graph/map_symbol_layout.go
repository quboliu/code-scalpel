package graph

// map_symbol_layout.go：文件内符号布局（03-design-symbol-layout）——把"等大方块拼成的矩阵"
// 换成「容器聚合 + 嵌套 squarified treemap 铺满 + 面积∝LOC」：
//   ① 容器聚合（语言无关）：方法/成员按 DEFINES/CONTAINS 边聚到它的类/结构体/接口/枚举；
//      无容器的符号（自由函数、常量、变量、Rust 全部方法）按 Kind 分组；
//   ② 嵌套 treemap：组 → 文件块（L1），成员 → 组内（L2），squarified 空间填充 = 铺满均匀不挤一侧；
//   ③ 面积∝LOC：每符号面积按代码行数（大函数/方法一眼变大），最小尺寸由 padRect 兜底。
// 纯函数、确定性（map 遍历前排序、squarify 权降序 tie-id）。

import (
	csneo4j "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
)

const (
	symGroupPad           = 10.0 // 组间留白（容器楼/函数区/常量区 之间）
	symMemberPad          = 4.0  // 组内成员间留白
	symContainerPad       = 4.0  // 容器楼内四周薄边
	symContainerTitleFrac = 0.18 // 容器楼顶部标题条占楼高比例（放类名）
	symContainerTitleMax  = 28.0 // 标题条最大高（世界单位）
)

// symbolLayout 是 arrangeSymbols 产物：叶子符号矩形 + 容器楼 frame + 容器成员数。
type symbolLayout struct {
	leaf        map[string]layout.Rect // 方法/函数/常量/变量/独立类型（渲染成房间卡片）
	container   map[string]layout.Rect // 有成员的 类/结构体/接口/枚举（渲染成"楼" frame，成员在内）
	memberCount map[string]int         // 容器 → 文件内成员数
}

// arrangeSymbols 文件内符号布局。container = member_id→container_id（语言无关，来自 DEFINES/CONTAINS）。
func arrangeSymbols(syms []csneo4j.ProjectSymbol, container map[string]string, box layout.Rect) symbolLayout {
	out := symbolLayout{leaf: map[string]layout.Rect{}, container: map[string]layout.Rect{}, memberCount: map[string]int{}}
	if len(syms) == 0 || box.W <= 0 || box.H <= 0 {
		return out
	}
	byID := make(map[string]csneo4j.ProjectSymbol, len(syms))
	idset := make(map[string]bool, len(syms))
	for _, s := range syms {
		byID[s.ID] = s
		idset[s.ID] = true
	}
	// containerOf：解析符号的容器（须同文件、是容器 kind、非自身），否则 ""。
	containerOf := func(id string) string {
		c := container[id]
		if c == "" || c == id || !idset[c] {
			return ""
		}
		if !isContainerKind(byID[c].Kind) {
			return ""
		}
		return c
	}
	// 哪些容器有≥1 成员（这些作 frame；无成员的类落 types 组当普通卡片）。
	usedContainer := map[string]bool{}
	for _, s := range syms {
		if c := containerOf(s.ID); c != "" {
			usedContainer[c] = true
		}
	}
	// 分组：成员 → "C:容器"；其余按 Kind → "G:func/type/const/var"。容器本身不作叶子。
	groups := map[string][]string{}
	for _, s := range syms {
		if usedContainer[s.ID] {
			continue
		}
		if c := containerOf(s.ID); c != "" {
			groups["C:"+c] = append(groups["C:"+c], s.ID)
			out.memberCount[c]++
			continue
		}
		groups[kindBucket(s.Kind)] = append(groups[kindBucket(s.Kind)], s.ID)
	}
	loc := func(id string) float64 {
		s := byID[id]
		l := float64(s.EndLine - s.StartLine + 1)
		if l < 1 {
			l = 1
		}
		return l
	}
	// L1：组 treemap（组权重 = 组内叶子 LOC 和；容器组再加容器自身 LOC）。
	groupItems := make([]treeItem, 0, len(groups))
	for g, ids := range groups {
		w := 0.0
		for _, id := range ids {
			w += loc(id)
		}
		if cid, ok := containerGroupID(g); ok {
			w += loc(cid)
		}
		groupItems = append(groupItems, treeItem{id: g, w: w})
	}
	groupRects := squarifyTreemap(groupItems, box, symGroupPad)
	// L2：每组内 treemap 成员（面积∝LOC）。
	for g, ids := range groups {
		grect, ok := groupRects[g]
		if !ok {
			continue
		}
		fill := grect
		if cid, isC := containerGroupID(g); isC {
			out.container[cid] = grect // 容器楼 frame = 组矩形
			fill = insetForContainer(grect)
		}
		items := make([]treeItem, 0, len(ids))
		for _, id := range ids {
			items = append(items, treeItem{id: id, w: loc(id)})
		}
		for id, r := range squarifyTreemap(items, fill, symMemberPad) {
			out.leaf[id] = r
		}
	}
	return out
}

func isContainerKind(k string) bool {
	switch k {
	case "Struct", "Class", "Interface", "Enum":
		return true
	}
	return false
}

// kindBucket 把无容器符号按 Kind 归组（语言无关；Function/Method 同区、类型同区、常量/变量各一区）。
func kindBucket(k string) string {
	switch k {
	case "Function", "Method":
		return "G:func"
	case "Constant":
		return "G:const"
	case "Variable":
		return "G:var"
	default: // Struct/Class/Interface/Enum/NamedType/TypeAlias/… 无成员的类型
		return "G:type"
	}
}

// containerGroupID 从组 key 还原容器 id（"C:<id>" → id）；非容器组返回 ("",false)。
func containerGroupID(g string) (string, bool) {
	if len(g) > 2 && g[0] == 'C' && g[1] == ':' {
		return g[2:], true
	}
	return "", false
}

// insetForContainer 给容器楼留顶部标题条（放类名）+ 四周薄边，成员填入剩余空间。
func insetForContainer(r layout.Rect) layout.Rect {
	title := r.H * symContainerTitleFrac
	if title > symContainerTitleMax {
		title = symContainerTitleMax
	}
	pad := symContainerPad
	in := layout.Rect{X: r.X + pad, Y: r.Y + title, W: r.W - 2*pad, H: r.H - title - pad}
	if in.W <= 0 || in.H <= 0 {
		return r
	}
	return in
}
