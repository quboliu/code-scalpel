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
