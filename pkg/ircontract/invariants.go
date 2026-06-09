package ircontract

import (
	"fmt"
	"sort"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// Violation 是一条 IR 结构不变量违规。
type Violation struct {
	Rule   string // 违反的不变量名
	Detail string // 人类可读细节
}

func (v Violation) String() string { return fmt.Sprintf("[%s] %s", v.Rule, v.Detail) }

// DuplicateNodeIDs 返回在一个 AnalysisResult 内出现多于一次的 node id（去重后排序）。
//
// 这是「IR 良构契约」的单一 dup 检测点：写入门（pkg/graph/neo4j validateIR，warn-only
// 策略 + metric）与测试契约（CheckIRInvariants 的 unique_node_id 硬违规）共用同一检测，
// 策略差异留在各消费者，避免检测逻辑各抄一份后漂移。
func DuplicateNodeIDs(ar *irv1.AnalysisResult) []string {
	seen := make(map[string]int, len(ar.GetNodes()))
	for _, n := range ar.GetNodes() {
		if n == nil {
			continue
		}
		seen[n.GetId()]++
	}
	var dup []string
	for id, c := range seen {
		if c > 1 {
			dup = append(dup, id)
		}
	}
	sort.Strings(dup)
	return dup
}

// CheckIRInvariants 对一个 AnalysisResult 跑全部结构不变量，返回所有违规（空表示良构）。
//
// 纯函数、无外部依赖、可在 unit 层运行——这是「IR 良构契约」的单一组合实现，由测试契约
// （tests/graphtest）整体消费、写入门（validateIR）按规则名分策略消费。检查项：
//   - non_nil          : AnalysisResult / 元素非 nil
//   - node_id_nonempty : 节点 id 非空
//   - unique_node_id   : 节点 id 唯一（复用 DuplicateNodeIDs）
//   - valid_node_type  : NodeType 非 UNSPECIFIED 且已知（复用 ValidateNodeType）
//   - valid_edge_type  : EdgeType 非 UNSPECIFIED
//   - no_dangling_edge : 边的 source/target 均指向已声明节点
//   - edge_vocab       : 边 (源类型, 边类型, 目标类型) 符合 vocab domain/range（复用 ValidateEdgeWithEndpoints）
//   - out_degree       : 强边无自环 + *-to-one 出度约束（复用 ValidateBatchOutDegree）
func CheckIRInvariants(ar *irv1.AnalysisResult) []Violation {
	if ar == nil {
		return []Violation{{Rule: "non_nil", Detail: "AnalysisResult is nil"}}
	}

	var vs []Violation

	nodeType := make(map[string]irv1.NodeType, len(ar.GetNodes()))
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
		nodeType[id] = n.GetType()
		if err := ValidateNodeType(n.GetType()); err != nil {
			vs = append(vs, Violation{"valid_node_type", fmt.Sprintf("node id=%q: %v", id, err)})
		}
	}

	// 唯一性：复用单一 dup 检测。
	for _, id := range DuplicateNodeIDs(ar) {
		vs = append(vs, Violation{"unique_node_id", fmt.Sprintf("duplicate node id %q", id)})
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
			if err := ValidateEdgeWithEndpoints(e.GetType(), srcT, dstT); err != nil {
				vs = append(vs, Violation{"edge_vocab", fmt.Sprintf("edge %s->%s: %v", e.GetSourceId(), e.GetTargetId(), err)})
			}
		}
	}

	if err := ValidateBatchOutDegree(ar.GetEdges()); err != nil {
		vs = append(vs, Violation{"out_degree", err.Error()})
	}

	return vs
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
