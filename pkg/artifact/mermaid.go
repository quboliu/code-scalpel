package artifact

import (
	"fmt"
	"sort"
	"strings"
)

// mermaidOptions 控制确定性架构图的规模上界。
type mermaidOptions struct {
	MaxNodes int
	MaxEdges int
}

func defaultMermaidOptions() mermaidOptions {
	return mermaidOptions{MaxNodes: 40, MaxEdges: 60}
}

// mermaidResult 是确定性架构图渲染结果（block + 用于 meta/观测的规模信息）。
type mermaidResult struct {
	Block     string
	NodeCount int
	EdgeCount int
	Truncated bool
}

// buildPackageGraphMermaid 把图谱证据（包=节点，imports/cross-calls=边）确定性渲染成
// 一个 ```mermaid fenced block。不依赖 LLM —— 图谱即真相，杜绝幻觉。
//
// 返回 (result, true) 当且仅当存在至少一条两端都在节点集中的边；否则 (zero, false)，
// 让退化项目（无依赖边 / 包层坏）fail-open 跳过而非画误导性空图。
func buildPackageGraphMermaid(e ProjectEvidence, opts mermaidOptions) (mermaidResult, bool) {
	if opts.MaxNodes <= 0 {
		opts.MaxNodes = defaultMermaidOptions().MaxNodes
	}
	if opts.MaxEdges <= 0 {
		opts.MaxEdges = defaultMermaidOptions().MaxEdges
	}

	// 1) 合并 + 去重边（按 source->target 聚合 count，保留首个 kind），确定性排序。
	type edgeKey struct{ src, dst string }
	agg := map[edgeKey]*PackageRelationEvidence{}
	order := []edgeKey{}
	addEdge := func(r PackageRelationEvidence) {
		src := strings.TrimSpace(r.Source)
		dst := strings.TrimSpace(r.Target)
		if src == "" || dst == "" || src == dst {
			return
		}
		k := edgeKey{src, dst}
		if cur, ok := agg[k]; ok {
			cur.Count += r.Count
			return
		}
		cp := r
		cp.Source, cp.Target = src, dst
		agg[k] = &cp
		order = append(order, k)
	}
	for _, r := range e.PackageRelations {
		addEdge(r)
	}
	for _, r := range e.CrossPackageCalls {
		addEdge(r)
	}
	if len(agg) == 0 {
		return mermaidResult{}, false
	}

	edges := make([]PackageRelationEvidence, 0, len(agg))
	for _, k := range order {
		edges = append(edges, *agg[k])
	}
	// 按 count 降序、再按字典序，保证确定性。
	sort.SliceStable(edges, func(i, j int) bool {
		if edges[i].Count != edges[j].Count {
			return edges[i].Count > edges[j].Count
		}
		return edges[i].Source+"\x00"+edges[i].Target < edges[j].Source+"\x00"+edges[j].Target
	})

	// 2) 选节点：优先出现在（截断后）边里的包；可选包含包元数据用于标签。
	pkgMeta := map[string]PackageEvidence{}
	for _, p := range e.Packages {
		path := strings.TrimSpace(p.Path)
		if path == "" {
			continue
		}
		if _, ok := pkgMeta[path]; !ok {
			pkgMeta[path] = p
		}
	}

	// 先按 MaxEdges 截断，再据保留边收集节点；超过 MaxNodes 时进一步裁边。
	truncated := false
	if len(edges) > opts.MaxEdges {
		edges = edges[:opts.MaxEdges]
		truncated = true
	}

	nodeOrder := []string{}
	nodeSeen := map[string]bool{}
	touch := func(path string) {
		if !nodeSeen[path] {
			nodeSeen[path] = true
			nodeOrder = append(nodeOrder, path)
		}
	}
	keptEdges := make([]PackageRelationEvidence, 0, len(edges))
	for _, ed := range edges {
		// 节点上界：若加入这条边会超过 MaxNodes 且两端尚未全部出现，则停止纳入新节点。
		newNodes := 0
		if !nodeSeen[ed.Source] {
			newNodes++
		}
		if !nodeSeen[ed.Target] {
			newNodes++
		}
		if len(nodeOrder)+newNodes > opts.MaxNodes {
			truncated = true
			continue
		}
		touch(ed.Source)
		touch(ed.Target)
		keptEdges = append(keptEdges, ed)
	}
	if len(keptEdges) == 0 || len(nodeOrder) == 0 {
		return mermaidResult{}, false
	}

	// 3) 稳定 ID 映射（按确定性节点顺序），Mermaid ID 不能含特殊字符。
	id := map[string]string{}
	for i, path := range nodeOrder {
		id[path] = fmt.Sprintf("p%d", i)
	}

	var b strings.Builder
	b.WriteString("```mermaid\n")
	b.WriteString("flowchart LR\n")
	for _, path := range nodeOrder {
		label := nodeLabel(path, pkgMeta[path])
		fmt.Fprintf(&b, "    %s[%s]\n", id[path], mermaidQuote(label))
	}
	for _, ed := range keptEdges {
		if ed.Count > 0 {
			fmt.Fprintf(&b, "    %s -->|%s| %s\n", id[ed.Source], mermaidEdgeLabel(ed), id[ed.Target])
		} else {
			fmt.Fprintf(&b, "    %s --> %s\n", id[ed.Source], id[ed.Target])
		}
	}
	b.WriteString("```")
	return mermaidResult{
		Block:     b.String(),
		NodeCount: len(nodeOrder),
		EdgeCount: len(keptEdges),
		Truncated: truncated,
	}, true
}

// buildCallChainMermaid 把一条关键流程的调用链边确定性渲染成 ```mermaid flowchart TD。
// 不依赖 LLM——基于真实 CALLS 边。去重 / 自环过滤 / 节点边上界 / 无边 fail-open，
// 与 buildPackageGraphMermaid 同模式（task 202606220547 切片4）。
func buildCallChainMermaid(flow FlowEvidence, opts mermaidOptions) (mermaidResult, bool) {
	if opts.MaxNodes <= 0 {
		opts.MaxNodes = defaultMermaidOptions().MaxNodes
	}
	if opts.MaxEdges <= 0 {
		opts.MaxEdges = defaultMermaidOptions().MaxEdges
	}
	type edgeKey struct{ src, dst string }
	seen := map[edgeKey]bool{}
	type edge struct{ src, dst string }
	edges := make([]edge, 0, len(flow.Edges))
	for _, e := range flow.Edges {
		src := strings.TrimSpace(e.Caller)
		dst := strings.TrimSpace(e.Callee)
		if src == "" || dst == "" || src == dst {
			continue
		}
		k := edgeKey{src, dst}
		if seen[k] {
			continue
		}
		seen[k] = true
		edges = append(edges, edge{src, dst})
	}
	if len(edges) == 0 {
		return mermaidResult{}, false
	}
	truncated := false
	if len(edges) > opts.MaxEdges {
		edges = edges[:opts.MaxEdges]
		truncated = true
	}

	id := map[string]string{}
	order := []string{}
	ensure := func(name string) (string, bool) {
		if v, ok := id[name]; ok {
			return v, true
		}
		if len(order) >= opts.MaxNodes {
			return "", false
		}
		v := fmt.Sprintf("f%d", len(order))
		id[name] = v
		order = append(order, name)
		return v, true
	}
	kept := make([]edge, 0, len(edges))
	for _, e := range edges {
		sid, ok1 := ensure(e.src)
		did, ok2 := ensure(e.dst)
		if !ok1 || !ok2 {
			truncated = true
			continue
		}
		kept = append(kept, edge{sid, did})
	}
	if len(kept) == 0 {
		return mermaidResult{}, false
	}

	var b strings.Builder
	b.WriteString("```mermaid\n")
	b.WriteString("flowchart TD\n")
	for _, name := range order {
		fmt.Fprintf(&b, "    %s[%s]\n", id[name], mermaidQuote(name))
	}
	for _, e := range kept {
		fmt.Fprintf(&b, "    %s --> %s\n", e.src, e.dst)
	}
	b.WriteString("```")
	return mermaidResult{Block: b.String(), NodeCount: len(order), EdgeCount: len(kept), Truncated: truncated}, true
}

// buildClassDiagramMermaid 把类型关系证据（IMPLEMENTS 接口实现 / EMBEDS 内嵌 + 受限方法）
// 确定性渲染成一个 ```mermaid classDiagram block —— Go 多态/组合的结构真相，非 LLM 绘制。
// 与 buildPackageGraphMermaid/buildCallChainMermaid 同模式：去重 / 节点·边上界 / 别名 ID 消毒 /
// 无类型关系则 fail-open（返回 false，不画误导性空图）。task 202606221050 BE1。
//
// 用别名 ID（c0/c1…）+ 方括号展示标签 + `<<interface>>` 注解 + `id : +method()` 成员行，
// 全是 mermaid 稳健语法，规避类型名含特殊字符/重名导致的解析问题。
func buildClassDiagramMermaid(tr TypeRelationsEvidence, opts mermaidOptions) (mermaidResult, bool) {
	if opts.MaxNodes <= 0 {
		opts.MaxNodes = defaultMermaidOptions().MaxNodes
	}
	if opts.MaxEdges <= 0 {
		opts.MaxEdges = defaultMermaidOptions().MaxEdges
	}
	if len(tr.Types) == 0 {
		return mermaidResult{}, false
	}

	// 以 QN 为稳定身份（消歧同名异包类型，codex review P2）；别名 ID + 短名展示。
	id := map[string]string{}
	order := []string{}
	type classInfo struct {
		label   string
		kind    string
		methods []string
	}
	info := map[string]classInfo{}
	for _, t := range tr.Types {
		qn := strings.TrimSpace(t.QN)
		if qn == "" {
			qn = strings.TrimSpace(t.Name)
		}
		if qn == "" {
			continue
		}
		if _, ok := id[qn]; ok {
			continue
		}
		if len(order) >= opts.MaxNodes {
			break
		}
		id[qn] = fmt.Sprintf("c%d", len(order))
		order = append(order, qn)
		label := strings.TrimSpace(t.Name)
		if label == "" {
			label = qn
		}
		info[qn] = classInfo{label: label, kind: strings.ToLower(strings.TrimSpace(t.Kind)), methods: t.Methods}
	}
	if len(order) == 0 {
		return mermaidResult{}, false
	}

	type cedge struct{ from, to, rel string }
	seen := map[string]bool{}
	edges := make([]cedge, 0, len(tr.Relations))
	truncated := false
	for _, e := range tr.Relations {
		from := strings.TrimSpace(e.From)
		to := strings.TrimSpace(e.To)
		if from == "" || to == "" || from == to {
			continue
		}
		// 仅连两端都在节点集中的边（按 QN 身份），孤儿边丢弃，杜绝悬空引用。
		fid, ok1 := id[from]
		tid, ok2 := id[to]
		if !ok1 || !ok2 {
			truncated = true
			continue
		}
		k := fid + "|" + tid + "|" + e.Kind
		if seen[k] {
			continue
		}
		if len(edges) >= opts.MaxEdges {
			truncated = true
			break
		}
		seen[k] = true
		edges = append(edges, cedge{from: fid, to: tid, rel: strings.ToLower(strings.TrimSpace(e.Kind))})
	}

	var b strings.Builder
	b.WriteString("```mermaid\n")
	b.WriteString("classDiagram\n")
	for _, qn := range order {
		cid := id[qn]
		ci := info[qn]
		fmt.Fprintf(&b, "    class %s[%s]\n", cid, mermaidQuote(classLabel(ci.label)))
		if ci.kind == "interface" {
			fmt.Fprintf(&b, "    <<interface>> %s\n", cid)
		}
		for _, m := range ci.methods {
			if mm := sanitizeMember(m); mm != "" {
				fmt.Fprintf(&b, "    %s : +%s()\n", cid, mm)
			}
		}
	}
	for _, e := range edges {
		switch e.rel {
		case "implements":
			fmt.Fprintf(&b, "    %s ..|> %s : implements\n", e.from, e.to)
		case "embeds":
			fmt.Fprintf(&b, "    %s --|> %s : embeds\n", e.from, e.to)
		default:
			fmt.Fprintf(&b, "    %s --> %s\n", e.from, e.to)
		}
	}
	b.WriteString("```")
	return mermaidResult{Block: b.String(), NodeCount: len(order), EdgeCount: len(edges), Truncated: truncated}, true
}

// classLabel 清洗类型名作类图展示标签：去泛型实参后缀（Foo[T] → Foo）、去首尾空白。
func classLabel(name string) string {
	name = strings.TrimSpace(name)
	if i := strings.IndexByte(name, '['); i > 0 {
		name = name[:i]
	}
	return name
}

// sanitizeMember 清洗方法名为 mermaid 类图安全的成员标识（仅保留字母数字下划线，去泛型）。
func sanitizeMember(m string) string {
	m = strings.TrimSpace(m)
	if i := strings.IndexByte(m, '['); i > 0 {
		m = m[:i]
	}
	var b strings.Builder
	for _, r := range m {
		if r == '_' || (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// renderKeyFlowDiagrams 把多条关键流程确定性渲染成「多流程图」块（BE3，对标评测 gap：单源星形 →
// 多条真链路）：每条 = 标题 + flowchart 调用链图 + 关键调用点 file:line 清单（前端 linkify 成可点击）。
// 去星形已在 GetKeyFlows/rankKeyFlows 完成（in-repo fanout + 真多层优先）；此处只负责装配 + 上界。
// task 202606221050 BE3。
func renderKeyFlowDiagrams(flows []FlowEvidence, maxFlows int) (string, []map[string]any) {
	if maxFlows <= 0 {
		maxFlows = 3
	}
	var b strings.Builder
	metas := make([]map[string]any, 0, maxFlows)
	n := 0
	for _, kf := range flows {
		if n >= maxFlows {
			break
		}
		d, ok := buildCallChainMermaid(kf, defaultMermaidOptions())
		if !ok {
			continue
		}
		n++
		if b.Len() > 0 {
			b.WriteString("\n\n")
		}
		fmt.Fprintf(&b, "**流程 %d · `%s`**\n\n", n, kf.Root)
		b.WriteString(d.Block)
		if cs := flowCallSites(kf, 6); cs != "" {
			b.WriteString("\n\n关键调用点（可点击跳转源码）：\n")
			b.WriteString(cs)
		}
		metas = append(metas, map[string]any{
			"root": kf.Root, "node_count": d.NodeCount, "edge_count": d.EdgeCount, "truncated": d.Truncated,
		})
	}
	return strings.TrimSpace(b.String()), metas
}

// flowCallSites 列出一条流程里带 file:line 的代表调用点（按 caller→callee 去重、有界）。
// position 以纯文本输出，供前端 remarkFileLinks 自动 linkify 成可点击的文件深链。
func flowCallSites(kf FlowEvidence, max int) string {
	if max <= 0 {
		max = 6
	}
	var b strings.Builder
	seen := map[string]bool{}
	n := 0
	for _, e := range kf.Edges {
		pos := strings.TrimSpace(e.Position)
		if pos == "" {
			continue
		}
		caller := strings.TrimSpace(e.Caller)
		callee := strings.TrimSpace(e.Callee)
		if caller == "" || callee == "" {
			continue
		}
		key := caller + "\x00" + callee
		if seen[key] {
			continue
		}
		seen[key] = true
		fmt.Fprintf(&b, "- `%s` → `%s` %s\n", caller, callee, pos)
		n++
		if n >= max {
			break
		}
	}
	return strings.TrimSpace(b.String())
}

func nodeLabel(path string, meta PackageEvidence) string {
	label := strings.TrimSpace(meta.Name)
	// "main" 包名不可区分（多个 cmd/* 都叫 main → 架构图重复标签，见对标评测 gap）。
	// 用目录短名消歧：github.com/.../cmd/bench-neo4j → bench-neo4j。
	if label == "" || label == "main" {
		if short := shortPackageName(path); short != "" {
			return short
		}
	}
	return label
}

func shortPackageName(path string) string {
	path = strings.TrimSpace(path)
	path = strings.TrimRight(path, "/")
	if path == "" {
		return path
	}
	if idx := strings.LastIndexAny(path, "/."); idx >= 0 && idx < len(path)-1 {
		return path[idx+1:]
	}
	return path
}

func mermaidEdgeLabel(ed PackageRelationEvidence) string {
	kind := strings.TrimSpace(ed.Kind)
	if kind == "" {
		kind = "rel"
	}
	return fmt.Sprintf("%s %d", kind, ed.Count)
}

// mermaidQuote 把标签包进 Mermaid 的引号串语法，并转义内部双引号，
// 避免包名里的 `/` `(` `)` 等破坏节点定义。
func mermaidQuote(s string) string {
	s = strings.ReplaceAll(s, "\"", "&quot;")
	return "\"" + s + "\""
}
