// Package graphtest 是 Code Scalpel 的语义分析产物（IR / Neo4j 图谱）契约断言库。
//
// 设计背景（agentic/tasks/202606011406-industrial-test-system/03-design.md，D14）：
// 项目无 ground truth（不可能有人工标注的「标准图谱」），故「产物正确性」降维为三件可做的事：
//   1. 结构不变量（IR 自洽，不崩坏）        —— 本文件 CheckIR
//   2. contract facts（具体的「必有/绝不能有」）—— facts.go
//   3. canonical 类型集合校验               —— canonical.go / graph.go
//
// 不变量层复用 pkg/graph/neo4j 的 vocab 校验（单一规则来源），把原本只在「写图时」
// 强制的约束，提前到 IR 层、unit 层即可运行（纯函数，无外部依赖）。
package graphtest

import (
	"fmt"
	"sort"
	"strings"
	"testing"

	neo4jvocab "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// Violation 是一条结构不变量违规。
type Violation struct {
	Rule   string // 违反的不变量名
	Detail string // 人类可读细节
}

func (v Violation) String() string { return fmt.Sprintf("[%s] %s", v.Rule, v.Detail) }

// CheckIR 对一个 AnalysisResult 跑全部结构不变量，返回所有违规（空表示良构）。
//
// 纯函数，无外部依赖，可在 unit 层运行。检查项：
//   - non_nil            : AnalysisResult / 元素非 nil
//   - node_id_nonempty   : 节点 id 非空
//   - unique_node_id     : 节点 id 唯一
//   - valid_node_type    : NodeType 非 UNSPECIFIED 且已知（复用 ValidateNodeType）
//   - valid_edge_type    : EdgeType 非 UNSPECIFIED
//   - no_dangling_edge   : 边的 source/target 均指向已声明节点
//   - edge_vocab         : 边的 (源类型, 边类型, 目标类型) 符合 vocab domain/range（复用 ValidateEdgeWithEndpoints）
//   - out_degree         : 强边无自环 + *-to-one 出度约束（复用 ValidateBatchOutDegree）
func CheckIR(ar *irv1.AnalysisResult) []Violation {
	if ar == nil {
		return []Violation{{Rule: "non_nil", Detail: "AnalysisResult is nil"}}
	}

	var vs []Violation

	// 节点：唯一性 + 非空 id + 类型有效；同时建 id->NodeType 映射供边检查。
	nodeType := make(map[string]irv1.NodeType, len(ar.GetNodes()))
	seen := make(map[string]struct{}, len(ar.GetNodes()))
	for _, n := range ar.GetNodes() {
		if n == nil {
			vs = append(vs, Violation{"non_nil", "nil node in Nodes"})
			continue
		}
		id := n.GetId()
		if id == "" {
			vs = append(vs, Violation{"node_id_nonempty", fmt.Sprintf("node name=%q has empty id", n.GetName())})
			continue
		}
		if _, dup := seen[id]; dup {
			vs = append(vs, Violation{"unique_node_id", fmt.Sprintf("duplicate node id %q", id)})
		}
		seen[id] = struct{}{}
		nodeType[id] = n.GetType()
		if err := neo4jvocab.ValidateNodeType(n.GetType()); err != nil {
			vs = append(vs, Violation{"valid_node_type", fmt.Sprintf("node id=%q: %v", id, err)})
		}
	}

	// 边：类型有效 + 无悬空 + vocab domain/range。
	for _, e := range ar.GetEdges() {
		if e == nil {
			vs = append(vs, Violation{"non_nil", "nil edge in Edges"})
			continue
		}
		if e.GetType() == irv1.EdgeType_EDGE_TYPE_UNSPECIFIED {
			vs = append(vs, Violation{"valid_edge_type", fmt.Sprintf("edge %s->%s has UNSPECIFIED type", e.GetSourceId(), e.GetTargetId())})
		}
		srcT, srcOK := nodeType[e.GetSourceId()]
		dstT, dstOK := nodeType[e.GetTargetId()]
		if !srcOK {
			vs = append(vs, Violation{"no_dangling_edge", fmt.Sprintf("edge source %q is not a declared node", e.GetSourceId())})
		}
		if !dstOK {
			vs = append(vs, Violation{"no_dangling_edge", fmt.Sprintf("edge target %q is not a declared node", e.GetTargetId())})
		}
		if srcOK && dstOK && e.GetType() != irv1.EdgeType_EDGE_TYPE_UNSPECIFIED {
			if err := neo4jvocab.ValidateEdgeWithEndpoints(e.GetType(), srcT, dstT); err != nil {
				vs = append(vs, Violation{"edge_vocab", fmt.Sprintf("edge %s->%s: %v", e.GetSourceId(), e.GetTargetId(), err)})
			}
		}
	}

	// 批量出度 / 强边自环（复用 neo4j 校验，单一规则来源）。
	if err := neo4jvocab.ValidateBatchOutDegree(ar.GetEdges()); err != nil {
		vs = append(vs, Violation{"out_degree", err.Error()})
	}

	return vs
}

// AssertValidIR 在测试中断言 IR 良构（无任何不变量违规），否则 t.Fatal 并打印全部违规。
func AssertValidIR(t testing.TB, ar *irv1.AnalysisResult) {
	t.Helper()
	vs := CheckIR(ar)
	if len(vs) > 0 {
		t.Fatalf("IR has %d invariant violation(s):\n%s", len(vs), FormatViolations(vs))
	}
}

// FormatViolations 把违规列表排序后格式化为多行字符串（稳定输出，便于 diff）。
func FormatViolations(vs []Violation) string {
	lines := make([]string, 0, len(vs))
	for _, v := range vs {
		lines = append(lines, "  "+v.String())
	}
	sort.Strings(lines)
	return strings.Join(lines, "\n")
}
