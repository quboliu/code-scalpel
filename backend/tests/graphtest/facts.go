package graphtest

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// contract facts —— 对 IR 断言「具体的、必有/绝不能有的」语义事实。
//
// 这是 03-design.md D10 的核心：counts 下界只能证明「有东西产出」，
// 证明不了「调用接对了对象」。facts 直接钉住具体节点/边是否存在。
// 节点匹配同时看 Name 与 QualifiedName（任一相等即命中），以适配不同语言的命名风格。

// nameMatches 报告节点的 Name 或 QualifiedName 是否等于 want。
func nameMatches(n *irv1.Node, want string) bool {
	return n != nil && (n.GetName() == want || n.GetQualifiedName() == want)
}

// FindNode 返回第一个 (类型, 名称) 匹配的节点，找不到返回 nil。
func FindNode(ar *irv1.AnalysisResult, nodeType irv1.NodeType, name string) *irv1.Node {
	for _, n := range ar.GetNodes() {
		if n.GetType() == nodeType && nameMatches(n, name) {
			return n
		}
	}
	return nil
}

// HasNode 报告是否存在 (类型, 名称) 匹配的节点。
func HasNode(ar *irv1.AnalysisResult, nodeType irv1.NodeType, name string) bool {
	return FindNode(ar, nodeType, name) != nil
}

// idsByName 收集所有 Name/QualifiedName 命中 want 的节点 id 集合。
func idsByName(ar *irv1.AnalysisResult, want string) map[string]struct{} {
	out := map[string]struct{}{}
	for _, n := range ar.GetNodes() {
		if nameMatches(n, want) {
			out[n.GetId()] = struct{}{}
		}
	}
	return out
}

// HasEdge 报告是否存在一条 edgeType 边，其源节点名为 srcName、目标节点名为 dstName。
func HasEdge(ar *irv1.AnalysisResult, srcName string, edgeType irv1.EdgeType, dstName string) bool {
	srcIDs := idsByName(ar, srcName)
	dstIDs := idsByName(ar, dstName)
	if len(srcIDs) == 0 || len(dstIDs) == 0 {
		return false
	}
	for _, e := range ar.GetEdges() {
		if e.GetType() != edgeType {
			continue
		}
		if _, ok := srcIDs[e.GetSourceId()]; !ok {
			continue
		}
		if _, ok := dstIDs[e.GetTargetId()]; ok {
			return true
		}
	}
	return false
}

// CountNodes 返回某 NodeType 的节点数（counts 仅作烟测，不作语义护栏）。
func CountNodes(ar *irv1.AnalysisResult, nodeType irv1.NodeType) int {
	c := 0
	for _, n := range ar.GetNodes() {
		if n.GetType() == nodeType {
			c++
		}
	}
	return c
}

// CountEdges 返回某 EdgeType 的边数。
func CountEdges(ar *irv1.AnalysisResult, edgeType irv1.EdgeType) int {
	c := 0
	for _, e := range ar.GetEdges() {
		if e.GetType() == edgeType {
			c++
		}
	}
	return c
}

// --- 断言辅助（失败即 t.Fatal）---

// MustHaveNode 断言存在 (类型, 名称) 节点。
func MustHaveNode(t testing.TB, ar *irv1.AnalysisResult, nodeType irv1.NodeType, name string) {
	t.Helper()
	if !HasNode(ar, nodeType, name) {
		t.Fatalf("contract fact failed: expected node type=%s name=%q to exist", irv1.NodeType_name[int32(nodeType)], name)
	}
}

// MustHaveEdge 断言存在 srcName --edgeType--> dstName 的边。
func MustHaveEdge(t testing.TB, ar *irv1.AnalysisResult, srcName string, edgeType irv1.EdgeType, dstName string) {
	t.Helper()
	if !HasEdge(ar, srcName, edgeType, dstName) {
		t.Fatalf("contract fact failed: expected edge %q --%s--> %q to exist", srcName, irv1.EdgeType_name[int32(edgeType)], dstName)
	}
}

// MustNotHaveEdge 断言不存在 srcName --edgeType--> dstName 的边。
func MustNotHaveEdge(t testing.TB, ar *irv1.AnalysisResult, srcName string, edgeType irv1.EdgeType, dstName string) {
	t.Helper()
	if HasEdge(ar, srcName, edgeType, dstName) {
		t.Fatalf("contract fact failed: edge %q --%s--> %q must NOT exist", srcName, irv1.EdgeType_name[int32(edgeType)], dstName)
	}
}
