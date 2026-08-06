package ircontract

// vocab_constraint.go：SHACL-style 词表约束实施层
//
// 数据源：docs/adr/0004-vocabulary-domain-range.yaml（SoT，按 ADR-0002 演进流程治理）
// 嵌入副本：pkg/graph/neo4j/embed/0004-vocabulary-domain-range.yaml
//   - 因 //go:embed directive 不支持上级目录 `../`，需把 yaml 拷贝到本包子目录
//   - 修改 SoT 后，**必须**同步 embed/ 副本（保留 1:1 一致）
//   - 推荐做法：在 PR 中同时改两份，CI 加 diff 检查（待 v1.1 sprint 加 lint）
//
// 实施范围（v1.1 P0.1 词表治理）：
//   - ValidateEdgeWithEndpoints: 单条边语义验证（白名单 + domain/range + 自环）
//   - ValidateBatchOutDegree: 批次内 *-to-one source 出度 ≤ 1 + 强边自环
//   - IsSourceOutDegreeStrictOne: 判定边是否属于 *-to-one 出度受限集合

import (
	_ "embed"
	"fmt"
	"strings"

	"gopkg.in/yaml.v3"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const oneToOneSuffix = "-to-one"

//go:embed embed/0004-vocabulary-domain-range.yaml
var vocabDefinitionYAML []byte

type edgeConstraint struct {
	Sources     []irv1.NodeType
	Targets     []irv1.NodeType
	Cardinality string
	StrongEdge  bool
}

type rawVocabulary struct {
	Edges map[string]struct {
		SourceTypes []string `yaml:"source_types"`
		TargetTypes []string `yaml:"target_types"`
		Cardinality string   `yaml:"cardinality"`
	} `yaml:"edges"`
}

var edgeConstraints = make(map[irv1.EdgeType]edgeConstraint)

func init() {
	if err := loadEdgeConstraints(); err != nil {
		panic(fmt.Errorf("load vocabulary edge constraints: %w", err))
	}
}

func loadEdgeConstraints() error {
	docYAML := extractEdgesSection(sanitizeVocabYAML(vocabDefinitionYAML))
	var doc rawVocabulary
	if err := yaml.Unmarshal(docYAML, &doc); err != nil {
		return fmt.Errorf("parse vocab constraint yaml: %w", err)
	}

	for name, raw := range doc.Edges {
		edgeType, err := parseEdgeType(name)
		if err != nil {
			return fmt.Errorf("invalid edge name %q in vocabulary file: %w", name, err)
		}

		sources, err := parseNodeTypes(raw.SourceTypes)
		if err != nil {
			return fmt.Errorf("invalid source_types for edge %s: %w", name, err)
		}
		targets, err := parseNodeTypes(raw.TargetTypes)
		if err != nil {
			return fmt.Errorf("invalid target_types for edge %s: %w", name, err)
		}

		edgeConstraints[edgeType] = edgeConstraint{
			Sources:     sources,
			Targets:     targets,
			Cardinality: raw.Cardinality,
			StrongEdge:  isStrongEdgeType(edgeType),
		}
	}

	return nil
}

func sanitizeVocabYAML(raw []byte) []byte {
	lines := strings.Split(string(raw), "\n")
	for i, line := range lines {
		trim := strings.TrimSpace(line)
		if strings.HasPrefix(trim, "description:") {
			indent := line[:len(line)-len(strings.TrimLeft(line, " \t"))]
			lines[i] = indent + "description: \"\""
		}
	}
	return []byte(strings.Join(lines, "\n"))
}

func extractEdgesSection(raw []byte) []byte {
	lines := strings.Split(string(raw), "\n")
	started := false
	result := make([]string, 0, len(lines))

	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if !started {
			if trimmed == "edges:" {
				started = true
			}
			continue
		}
		if strings.HasPrefix(trimmed, "global_constraints:") {
			break
		}
		result = append(result, line)
	}
	result = append(result, "global_constraints: []")
	return []byte("edges:\n" + strings.Join(result, "\n"))
}

func parseEdgeType(raw string) (irv1.EdgeType, error) {
	value, ok := irv1.EdgeType_value["EDGE_TYPE_"+raw]
	if ok {
		return irv1.EdgeType(value), nil
	}
	value, ok = irv1.EdgeType_value[raw]
	if ok {
		return irv1.EdgeType(value), nil
	}
	return 0, fmt.Errorf("unsupported edge type: %s", raw)
}

func parseNodeTypes(raw []string) ([]irv1.NodeType, error) {
	result := make([]irv1.NodeType, 0, len(raw))
	for _, item := range raw {
		nodeType, err := parseNodeType(item)
		if err != nil {
			return nil, err
		}
		result = append(result, nodeType)
	}
	return result, nil
}

func parseNodeType(raw string) (irv1.NodeType, error) {
	value, ok := irv1.NodeType_value["NODE_TYPE_"+raw]
	if ok {
		return irv1.NodeType(value), nil
	}
	value, ok = irv1.NodeType_value[raw]
	if ok {
		return irv1.NodeType(value), nil
	}
	return 0, fmt.Errorf("unsupported node type: %s", raw)
}

// ValidateEdgeWithEndpoints validates whether edge has supported node endpoint types.
//
// The function only validates endpoint types and the SHACL domain/range mapping.
// Source out-degree strict one checks and strong-edge self-loop checks are handled
// by ValidateBatchOutDegree, because they require batch context / endpoint IDs.
func ValidateEdgeWithEndpoints(edge irv1.EdgeType, src, dst irv1.NodeType) error {
	if err := ValidateEdgeType(edge); err != nil {
		return fmt.Errorf("unsupported edge type: %w", err)
	}
	if err := ValidateNodeType(src); err != nil {
		return fmt.Errorf("unsupported source node type: %w", err)
	}
	if err := ValidateNodeType(dst); err != nil {
		return fmt.Errorf("unsupported target node type: %w", err)
	}

	constraint, ok := edgeConstraints[edge]
	if !ok {
		return fmt.Errorf("edge %s has no SHACL constraint", RelationName(edge))
	}
	if !nodeTypeIn(constraint.Sources, src) {
		return fmt.Errorf("edge %s does not allow source node type %s", RelationName(edge), src.String())
	}
	if !nodeTypeIn(constraint.Targets, dst) {
		return fmt.Errorf("edge %s does not allow target node type %s", RelationName(edge), dst.String())
	}
	return nil
}

// ValidateBatchOutDegree validates all source out-degree strict-one constraints.
//
// This validator must be called once on the full edge batch because it checks:
// 1) per-source out-degree for every `*-to-one` edge type;
// 2) strong-edge self-loop, which requires endpoint IDs.
func ValidateBatchOutDegree(edges []*irv1.Edge) error {
	type key struct {
		sourceID string
		edgeType irv1.EdgeType
	}
	counts := make(map[key]int, len(edges))
	for _, edge := range edges {
		if edge == nil {
			continue
		}
		constraint, ok := edgeConstraints[edge.GetType()]
		if !ok {
			return fmt.Errorf("edge %s has no SHACL constraint", edge.GetType())
		}
		if constraint.StrongEdge && edge.GetSourceId() == edge.GetTargetId() {
			return fmt.Errorf("edge %s is strong and does not allow self-loop", RelationName(edge.GetType()))
		}
		if !strings.HasSuffix(constraint.Cardinality, oneToOneSuffix) {
			continue
		}
		currentKey := key{sourceID: edge.GetSourceId(), edgeType: edge.GetType()}
		counts[currentKey]++
		if counts[currentKey] > 1 {
			return fmt.Errorf("edge %s source out-degree strict one violated for source=%s", RelationName(edge.GetType()), edge.GetSourceId())
		}
	}
	return nil
}

// IsSourceOutDegreeStrictOne reports whether edge cardinality is one-to-one or many-to-one.
// This corresponds to ADR-0004 `source_out_degree_strict_one` (vocabulary_version: 1.1.0).
func IsSourceOutDegreeStrictOne(edge irv1.EdgeType) bool {
	constraint, ok := edgeConstraints[edge]
	if !ok {
		return false
	}
	return strings.HasSuffix(constraint.Cardinality, oneToOneSuffix)
}

// isStrongEdgeType reports whether the edge belongs to the "strong-edge"
// class used by ADR-0004 `no_self_loop_for_strong_edges` —— 即归属/继承类语义
// 边，自环无意义（CONTAINS/DEFINES/IMPLEMENTS/...）。
//
// 注意：CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH 在 v1.0/v1.1 曾被
// 误列入此名单。控制流自环是命令式语言（`for{}` / `loop{}` / `goto label`）
// 在 SSA basic-block 表示里的合法原语，与 CALLS（递归）同等性质。v1.1.x bug-fix
// 修订（详见 ADR-0004 changelog）将其移出。
func isStrongEdgeType(edge irv1.EdgeType) bool {
	switch edge {
	case irv1.EdgeType_EDGE_TYPE_CONTAINS,
		irv1.EdgeType_EDGE_TYPE_DEFINES,
		irv1.EdgeType_EDGE_TYPE_DECLARES,
		irv1.EdgeType_EDGE_TYPE_IMPLEMENTS,
		irv1.EdgeType_EDGE_TYPE_EXTENDS,
		irv1.EdgeType_EDGE_TYPE_EMBEDS,
		irv1.EdgeType_EDGE_TYPE_ALIASES,
		irv1.EdgeType_EDGE_TYPE_UNDERLYING,
		irv1.EdgeType_EDGE_TYPE_CONSTRAINS,
		irv1.EdgeType_EDGE_TYPE_TYPE_PARAM_OF,
		irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
		irv1.EdgeType_EDGE_TYPE_PROMOTES:
		return true
	default:
		return false
	}
}

func nodeTypeIn(items []irv1.NodeType, target irv1.NodeType) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}
