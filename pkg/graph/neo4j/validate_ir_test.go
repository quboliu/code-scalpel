package neo4j

import (
	"strings"
	"testing"

	"github.com/prometheus/client_golang/prometheus/testutil"

	"github.com/quboliu/code-scalpel/backend/pkg/ircontract"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// node 构造助手。
func node(id string, t irv1.NodeType) *irv1.Node {
	return &irv1.Node{Id: id, Type: t}
}

// TestValidateIR_AcceptsAllMappableNodeTypes 断言：所有 proto 白名单内（非
// UNSPECIFIED）且有 Neo4j label 映射的节点类型都通过 validateIR。这同时证明收口后
// validateIR 的"接受集合"与收口前节点循环（ValidateNodeType + nodeTypeToLabel）一致。
func TestValidateIR_AcceptsAllMappableNodeTypes(t *testing.T) {
	for raw, name := range irv1.NodeType_name {
		if name == "NODE_TYPE_UNSPECIFIED" {
			continue
		}
		nt := irv1.NodeType(raw)
		result := &irv1.AnalysisResult{Nodes: []*irv1.Node{node("n:"+name, nt)}}
		if err := validateIR(result); err != nil {
			t.Fatalf("validateIR rejected valid node type %s: %v", name, err)
		}
	}
}

// TestValidateIR_RejectsInvalidNodeType 断言：UNSPECIFIED / 未知数值类型被 fail-closed
// 拒绝，错误信息保留 node_id 上下文（与收口前 upsertNodes/WriteNodes 的报错一致）。
func TestValidateIR_RejectsInvalidNodeType(t *testing.T) {
	cases := []struct {
		name string
		typ  irv1.NodeType
	}{
		{"unspecified", irv1.NodeType_NODE_TYPE_UNSPECIFIED},
		{"unknown-numeric", irv1.NodeType(999)},
		{"negative", irv1.NodeType(-1)},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			result := &irv1.AnalysisResult{Nodes: []*irv1.Node{node("bad-node", tc.typ)}}
			err := validateIR(result)
			if err == nil {
				t.Fatalf("validateIR should reject node type %v", tc.typ)
			}
			if !strings.Contains(err.Error(), "bad-node") {
				t.Fatalf("error should carry node_id context, got: %v", err)
			}
		})
	}
}

// TestValidateIR_EquivalentToScatteredNodeGate 逐类型对照收口前节点循环的判定逻辑
// （ValidateNodeType 通过且 nodeTypeToLabel 有映射 ⇔ 接受），断言 validateIR 的 node
// gate 与之逐点等价：不多拒、不少拒。
func TestValidateIR_EquivalentToScatteredNodeGate(t *testing.T) {
	// 覆盖白名单全集 + 若干非法值。
	candidates := []irv1.NodeType{
		irv1.NodeType_NODE_TYPE_UNSPECIFIED,
		irv1.NodeType(999),
		irv1.NodeType(-1),
	}
	for raw := range irv1.NodeType_name {
		candidates = append(candidates, irv1.NodeType(raw))
	}

	for _, nt := range candidates {
		// 收口前散落逻辑：先 ValidateNodeType，再 nodeTypeToLabel。
		legacyAccept := ircontract.ValidateNodeType(nt) == nil
		if legacyAccept {
			if _, err := nodeTypeToLabel(nt); err != nil {
				legacyAccept = false
			}
		}

		result := &irv1.AnalysisResult{Nodes: []*irv1.Node{node("x", nt)}}
		newAccept := validateIR(result) == nil

		if legacyAccept != newAccept {
			t.Fatalf("node type %v: legacy accept=%v but validateIR accept=%v", nt, legacyAccept, newAccept)
		}
	}
}

// TestValidateIR_DuplicateNodeIDsAreWarnOnly 断言 C 项行为：同结果内重复 node id
// 被检测到、metric 计数 +distinctDup，但 validateIR **不返回 error**（warn-only）。
func TestValidateIR_DuplicateNodeIDsAreWarnOnly(t *testing.T) {
	before := testutil.ToFloat64(metrics.GraphDuplicateNodeIDsTotal)

	result := &irv1.AnalysisResult{
		Nodes: []*irv1.Node{
			node("dup-1", irv1.NodeType_NODE_TYPE_FUNCTION),
			node("dup-1", irv1.NodeType_NODE_TYPE_FUNCTION), // 重复 id
			node("dup-2", irv1.NodeType_NODE_TYPE_METHOD),
			node("dup-2", irv1.NodeType_NODE_TYPE_METHOD), // 第二个重复 id
			node("unique", irv1.NodeType_NODE_TYPE_CLASS),
		},
	}

	if err := validateIR(result); err != nil {
		t.Fatalf("duplicate node ids must be warn-only, validateIR returned error: %v", err)
	}

	after := testutil.ToFloat64(metrics.GraphDuplicateNodeIDsTotal)
	if got := after - before; got != 2 {
		t.Fatalf("expected duplicate metric +2 (distinct duplicate ids), got +%v", got)
	}
}

// TestValidateIR_NoDuplicatesNoMetric 断言无重复时 metric 不动。
func TestValidateIR_NoDuplicatesNoMetric(t *testing.T) {
	before := testutil.ToFloat64(metrics.GraphDuplicateNodeIDsTotal)
	result := &irv1.AnalysisResult{
		Nodes: []*irv1.Node{
			node("a", irv1.NodeType_NODE_TYPE_FUNCTION),
			node("b", irv1.NodeType_NODE_TYPE_METHOD),
		},
	}
	if err := validateIR(result); err != nil {
		t.Fatalf("validateIR unexpected error: %v", err)
	}
	if after := testutil.ToFloat64(metrics.GraphDuplicateNodeIDsTotal); after != before {
		t.Fatalf("duplicate metric should not move, before=%v after=%v", before, after)
	}
}
