package neo4j

import (
	"fmt"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/pkg/ircontract"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// validateIR 是写入路径的单一 fail-closed 校验入口。它在 WriteIR /
// WriteIRIncremental 进入分阶段写入之前调用，集中执行收口前散落在 upsertNodes /
// WriteNodes 节点循环里、**当前已在强制**的 node-type 校验：
//
//  1. ValidateNodeType —— 节点类型必须在 proto 白名单内（排除 UNSPECIFIED）。
//  2. nodeTypeToLabel —— 节点类型必须有对应的 Neo4j label 映射。
//
// 等价性边界（勿擅自扩大，详见 task 202606090343 设计文档）：
//
//   - 本函数只承载"非变异、位置无关的 fail-closed 节点校验"。收口前这两项分别在
//     upsertNodes（增量路径）与 WriteNodes（全量路径）各写一遍，是重复的散落点；
//     这里收敛成单一入口，强制集合与收口前完全一致（白名单与 label 映射当前覆盖
//     同一组 18 个类型，任何无效类型两条都拒，强制语义不增不减）。
//
//   - 边校验 validateEdgeVocabulary **不**在此处调用。它会变异 result（为孤儿
//     target 边 emit external stub 节点、drop orphan 边、cardinality dedup、
//     domain/range mismatch drop），且其内部的 fail-closed 项 ValidateBatchOutDegree
//     跑在"已清洗"的边集上——位置敏感。若把它前移到写入前，stub 节点会被真正写入、
//     原本被静默丢弃的边会存活，属行为变更。故边校验仍留在 edge 阶段
//     （recreateEdges / WriteEdges）原位，孤边静默 DROP 语义保持不变。
//
//   - node-ID 同结果内去重为 warn-only（见 checkDuplicateNodeIDs），不在此 fail-closed。
func validateIR(result *irv1.AnalysisResult) error {
	for _, node := range result.GetNodes() {
		if err := ircontract.ValidateNodeType(node.GetType()); err != nil {
			return fmt.Errorf("invalid node type for node_id=%s: %w", node.GetId(), err)
		}
		if _, err := nodeTypeToLabel(node.GetType()); err != nil {
			return fmt.Errorf("writer: %w", err)
		}
	}
	checkDuplicateNodeIDs(result)
	return nil
}

// checkDuplicateNodeIDs 检测同一 AnalysisResult 内重复的 node ID。
//
// 这是 v1.3 IR 卫生收口（task 202606090343）新增的观测项，但**故意保持 warn-only**：
//
//   - 增量路径 upsertNodes 用 MERGE (id, project_id)，同批重复 id 会被静默合并
//     （后写覆盖先写，n += row）；全量路径 WriteNodes 用 CREATE，重复 id 会写成
//     多个同 id 节点。两者都不是期望行为。
//   - 但"是否真的有引擎产出重复 id"尚未在 live 栈用真实样例 ingest 验证。贸然
//     fail-closed 可能误拒当前合法的样例 IR，违反"存疑的新强制不许默默上线"。
//
// 因此此处仅 log + metric 计数，不返回 error。待 host 在 live 栈做症状级验证
// （真实样例 ingest 后观察 codescalpel_graph_duplicate_node_ids_total 是否为 0）
// 确认无误后，再由后续任务决定是否将去重升级为 fail-closed（在 validateIR 内
// 返回 error）。
func checkDuplicateNodeIDs(result *irv1.AnalysisResult) {
	// 单一 dup 检测来源 = ircontract.DuplicateNodeIDs（与测试契约共用）；
	// 这里只承载写入门的 warn-only 策略 + metric（待 TS 路径验证后再决定升级 fail-closed）。
	dup := ircontract.DuplicateNodeIDs(result)
	for _, id := range dup {
		slog.Warn("duplicate node id within analysis result (warn-only; not yet fail-closed)",
			"node_id", id)
	}
	if len(dup) > 0 {
		metrics.GraphDuplicateNodeIDsTotal.Add(float64(len(dup)))
		slog.Warn("analysis result contains duplicate node ids before write",
			"distinct_duplicate_ids", len(dup),
			"total_nodes", len(result.GetNodes()))
	}
}
