package neo4j

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const (
	nodeBatchSize  = 500
	edgeBatchSize  = 1000
	clearBatchSize = 1000
)

type WriteStage string

const (
	WriteStageClear  WriteStage = "clear"
	WriteStageNodes  WriteStage = "nodes"
	WriteStageEdges  WriteStage = "edges"
	WriteStageDetect WriteStage = "detect" // deletion detection
)

type WriteProgress struct {
	Stage     WriteStage
	Completed int
	Total     int
}

// WriteIR writes the analysis result to Neo4j as a graph.
func (c *Client) WriteIR(ctx context.Context, projectID string, result *irv1.AnalysisResult) error {
	return c.WriteIRWithProgress(ctx, projectID, result, nil)
}

func (c *Client) WriteIRWithProgress(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(WriteProgress)) error {
	// Clear existing data for this project first
	if err := c.ClearProject(ctx, projectID, report); err != nil {
		return fmt.Errorf("failed to clear project: %w", err)
	}

	// Write nodes
	if err := c.WriteNodes(ctx, projectID, result, report); err != nil {
		return fmt.Errorf("failed to write nodes: %w", err)
	}

	// Write edges
	if err := c.WriteEdges(ctx, projectID, result, report); err != nil {
		return fmt.Errorf("failed to write edges: %w", err)
	}

	return nil
}

// WriteIRIncremental performs a three-phase incremental write:
//  1. MERGE nodes — upsert with temporal properties
//  2. MERGE edges — recreate edges for the new version (delete old + create new)
//  3. Detect deletions — mark untouched nodes/edges as deleted
//
// It returns a summary of changes (added, modified, removed counts).
func (c *Client) WriteIRIncremental(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(WriteProgress)) (*IncrementalWriteStats, error) {
	processTime := time.Now()
	processTimeStr := processTime.Format(time.RFC3339)
	stats := &IncrementalWriteStats{}

	// Phase 1: Upsert nodes with temporal properties
	slog.Info("incremental write: phase 1 — upsert nodes", "project_id", projectID, "node_count", len(result.GetNodes()))
	if err := c.upsertNodes(ctx, projectID, result, processTimeStr, stats, report); err != nil {
		return stats, fmt.Errorf("phase 1 upsert nodes: %w", err)
	}

	// Phase 2: Recreate edges — delete all active edges then create new ones
	// Edge-level MERGE is impractical (composite key on src+tgt+type is expensive),
	// so we delete existing active edges and recreate from the new IR.
	slog.Info("incremental write: phase 2 — recreate edges", "project_id", projectID, "edge_count", len(result.GetEdges()))
	if err := c.recreateEdges(ctx, projectID, result, processTimeStr, report); err != nil {
		return stats, fmt.Errorf("phase 2 recreate edges: %w", err)
	}

	// Phase 3: Detect deletions — mark nodes not touched in this run
	slog.Info("incremental write: phase 3 — detect deletions", "project_id", projectID)
	removed, err := c.detectDeletions(ctx, projectID, processTimeStr)
	if err != nil {
		return stats, fmt.Errorf("phase 3 detect deletions: %w", err)
	}
	stats.NodesRemoved = int64(removed)

	emitWriteProgress(report, WriteProgress{Stage: WriteStageDetect, Completed: 1, Total: 1})

	return stats, nil
}

// IncrementalWriteStats summarises the changes from an incremental write.
type IncrementalWriteStats struct {
	NodesAdded    int64
	NodesModified int64
	NodesRemoved  int64
}

// upsertNodes merges nodes into the graph with temporal properties.
func (c *Client) upsertNodes(ctx context.Context, projectID string, result *irv1.AnalysisResult, processTime string, stats *IncrementalWriteStats, report func(WriteProgress)) error {
	grouped := make(map[string][]map[string]any)
	for _, node := range result.GetNodes() {
		if err := ValidateNodeType(node.GetType()); err != nil {
			return fmt.Errorf("invalid node type for node_id=%s: %w", node.GetId(), err)
		}
		label, err := nodeTypeToLabel(node.GetType())
		if err != nil {
			return fmt.Errorf("writer: %w", err)
		}
		contentHash := ComputeContentHash(node)

		props := map[string]any{
			"id":             node.GetId(),
			"name":           node.GetName(),
			"qualified_name": node.GetQualifiedName(),
			"project_id":     projectID,
			"content_hash":   contentHash,
		}
		if loc := node.GetLocation(); loc != nil {
			props["file"] = loc.GetFilePath()
			props["start_line"] = loc.GetStartLine()
			props["end_line"] = loc.GetEndLine()
			if col := loc.GetStartColumn(); col > 0 {
				props["start_column"] = col
			}
			if col := loc.GetEndColumn(); col > 0 {
				props["end_column"] = col
			}
		}
		for k, v := range node.GetProperties() {
			props[k] = v
		}
		coerceProperties(props)
		grouped[label] = append(grouped[label], props)
	}

	labels := make([]string, 0, len(grouped))
	for label := range grouped {
		labels = append(labels, label)
	}
	slices.Sort(labels)

	totalBatches := 0
	for _, label := range labels {
		totalBatches += batchCount(len(grouped[label]), nodeBatchSize)
	}
	completedBatches := 0

	for _, label := range labels {
		// MERGE on (id, project_id). On create, set valid_from. Always update last_updated.
		// If content_hash changed, the SET clause updates all properties.
		query := fmt.Sprintf(`
			UNWIND $rows AS row
			MERGE (n:Entity:%s {id: row.id, project_id: row.project_id})
			ON CREATE SET
				n = row,
				n.valid_from = datetime($processTime),
				n.last_updated = datetime($processTime),
				n._created = true
			ON MATCH SET
				n.last_updated = datetime($processTime),
				n._modified = (n.content_hash <> row.content_hash),
				n += row
			REMOVE n:Deleted
			SET n.valid_to = null
		`, label)

		if err := c.writeBatches(ctx, query, grouped[label], nodeBatchSize, func(done int, rows int) {
			completedBatches += done
			metrics.GraphNodesWritten.WithLabelValues(label).Add(float64(rows))
			emitWriteProgress(report, WriteProgress{
				Stage:     WriteStageNodes,
				Completed: completedBatches,
				Total:     totalBatches,
			})
		}, map[string]any{"processTime": processTime}); err != nil {
			return fmt.Errorf("failed to upsert %s nodes: %w", label, err)
		}
	}

	// Count created and modified nodes
	created, modified, err := c.countUpsertStats(ctx, projectID)
	if err != nil {
		slog.Warn("failed to count upsert stats", "error", err)
	} else {
		stats.NodesAdded = created
		stats.NodesModified = modified
	}

	// Clean up temporary markers
	if err := c.cleanupUpsertMarkers(ctx, projectID); err != nil {
		slog.Warn("failed to cleanup upsert markers", "error", err)
	}

	return nil
}

// recreateEdges deletes all active edges for the project, then creates new ones.
func (c *Client) recreateEdges(ctx context.Context, projectID string, result *irv1.AnalysisResult, processTime string, report func(WriteProgress)) error {
	if err := validateEdgeVocabulary(result); err != nil {
		return fmt.Errorf("writer: vocab validation failed: %w", err)
	}

	// Delete existing edges between non-deleted nodes
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			WHERE NOT a:Deleted AND NOT b:Deleted
			  AND type(r) <> 'Snapshot'
			DELETE r
		`, map[string]any{"projectId": projectID})
		return nil, err
	})
	if err != nil {
		return fmt.Errorf("failed to delete old edges: %w", err)
	}

	// Create new edges from IR
	grouped := make(map[string][]map[string]any)
	for _, edge := range result.GetEdges() {
		relType := edgeTypeToRelType(edge.GetType())
		props := make(map[string]any, len(edge.GetProperties())+2)
		for k, v := range edge.GetProperties() {
			props[k] = v
		}
		setDefaultEdgeProps(props)
		grouped[relType] = append(grouped[relType], map[string]any{
			"source_id":  edge.GetSourceId(),
			"target_id":  edge.GetTargetId(),
			"props":      props,
			"project_id": projectID,
		})
	}

	relTypes := make([]string, 0, len(grouped))
	for relType := range grouped {
		relTypes = append(relTypes, relType)
	}
	slices.Sort(relTypes)

	totalBatches := 0
	for _, relType := range relTypes {
		totalBatches += batchCount(len(grouped[relType]), edgeBatchSize)
	}
	completedBatches := 0

	for _, relType := range relTypes {
		query := fmt.Sprintf(`
			UNWIND $rows AS row
			MATCH (source:Entity {id: row.source_id, project_id: row.project_id})
			MATCH (target:Entity {id: row.target_id, project_id: row.project_id})
			WHERE NOT source:Deleted AND NOT target:Deleted
			CREATE (source)-[r:%s]->(target)
			SET r = row.props
		`, relType)
		if err := c.writeBatches(ctx, query, grouped[relType], edgeBatchSize, func(done int, rows int) {
			completedBatches += done
			metrics.GraphEdgesWritten.WithLabelValues(relType).Add(float64(rows))
			emitWriteProgress(report, WriteProgress{
				Stage:     WriteStageEdges,
				Completed: completedBatches,
				Total:     totalBatches,
			})
		}, nil); err != nil {
			return fmt.Errorf("failed to write %s edges: %w", relType, err)
		}
	}

	return nil
}

// detectDeletions marks nodes not updated in this cycle as deleted.
func (c *Client) detectDeletions(ctx context.Context, projectID, processTime string) (int, error) {
	result, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			  AND n.last_updated <> datetime($processTime)
			SET n.valid_to = datetime($processTime), n:Deleted
			RETURN count(n) AS removed
		`, map[string]any{
			"projectId":   projectID,
			"processTime": processTime,
		})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		v, _ := record.Get("removed")
		switch val := v.(type) {
		case int64:
			return int(val), nil
		case int:
			return val, nil
		default:
			return 0, nil
		}
	})
	if err != nil {
		return 0, err
	}
	return result.(int), nil
}

// countUpsertStats counts created and modified nodes from upsert markers.
func (c *Client) countUpsertStats(ctx context.Context, projectID string) (int64, int64, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE n._created = true OR n._modified = true
			RETURN
				count(CASE WHEN n._created = true THEN 1 END) AS created,
				count(CASE WHEN n._modified = true THEN 1 END) AS modified
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		c1, _ := record.Get("created")
		c2, _ := record.Get("modified")
		return [2]int64{toInt64(c1), toInt64(c2)}, nil
	})
	if err != nil {
		return 0, 0, err
	}
	counts := result.([2]int64)
	return counts[0], counts[1], nil
}

// cleanupUpsertMarkers removes temporary _created/_modified markers.
func (c *Client) cleanupUpsertMarkers(ctx context.Context, projectID string) error {
	_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE n._created IS NOT NULL OR n._modified IS NOT NULL
			REMOVE n._created, n._modified
		`, map[string]any{"projectId": projectID})
		return nil, err
	})
	return err
}

func toInt64(v any) int64 {
	switch val := v.(type) {
	case int64:
		return val
	case int:
		return int64(val)
	default:
		return 0
	}
}

// ClearProject removes all existing graph data for a project.
func (c *Client) ClearProject(ctx context.Context, projectID string, report func(WriteProgress)) error {
	totalNodes, err := c.countProjectNodes(ctx, projectID)
	if err != nil {
		return err
	}
	if totalNodes == 0 {
		emitWriteProgress(report, WriteProgress{Stage: WriteStageClear, Completed: 1, Total: 1})
		return nil
	}

	totalBatches := batchCount(totalNodes, clearBatchSize)
	completedBatches := 0
	for {
		deleted, err := c.deleteProjectBatch(ctx, projectID, clearBatchSize)
		if err != nil {
			return err
		}
		if deleted == 0 {
			break
		}
		completedBatches++
		emitWriteProgress(report, WriteProgress{
			Stage:     WriteStageClear,
			Completed: completedBatches,
			Total:     totalBatches,
		})
	}
	return nil
}

// WriteNodes creates nodes in Neo4j from the IR result.
func (c *Client) WriteNodes(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(WriteProgress)) error {
	grouped := make(map[string][]map[string]any)
	for _, node := range result.GetNodes() {
		if err := ValidateNodeType(node.GetType()); err != nil {
			return fmt.Errorf("invalid node type for node_id=%s: %w", node.GetId(), err)
		}
		label, err := nodeTypeToLabel(node.GetType())
		if err != nil {
			return fmt.Errorf("writer: %w", err)
		}
		props := map[string]any{
			"id":             node.GetId(),
			"name":           node.GetName(),
			"qualified_name": node.GetQualifiedName(),
			"project_id":     projectID,
		}
		if loc := node.GetLocation(); loc != nil {
			props["file"] = loc.GetFilePath()
			props["start_line"] = loc.GetStartLine()
			props["end_line"] = loc.GetEndLine()
			if col := loc.GetStartColumn(); col > 0 {
				props["start_column"] = col
			}
			if col := loc.GetEndColumn(); col > 0 {
				props["end_column"] = col
			}
		}
		for k, v := range node.GetProperties() {
			props[k] = v
		}
		coerceProperties(props)
		grouped[label] = append(grouped[label], props)
	}

	labels := make([]string, 0, len(grouped))
	for label := range grouped {
		labels = append(labels, label)
	}
	slices.Sort(labels)

	totalBatches := 0
	for _, label := range labels {
		totalBatches += batchCount(len(grouped[label]), nodeBatchSize)
	}
	completedBatches := 0

	for _, label := range labels {
		query := fmt.Sprintf(`
			UNWIND $rows AS row
			CREATE (n:Entity:%s)
			SET n = row
		`, label)
		if err := c.writeBatches(ctx, query, grouped[label], nodeBatchSize, func(done int, rows int) {
			completedBatches += done
			metrics.GraphNodesWritten.WithLabelValues(label).Add(float64(rows))
			emitWriteProgress(report, WriteProgress{
				Stage:     WriteStageNodes,
				Completed: completedBatches,
				Total:     totalBatches,
			})
		}); err != nil {
			return fmt.Errorf("failed to write %s nodes: %w", label, err)
		}
	}

	return nil
}

// WriteEdges creates relationships in Neo4j from the IR result.
func (c *Client) WriteEdges(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(WriteProgress)) error {
	if err := validateEdgeVocabulary(result); err != nil {
		return fmt.Errorf("writer: vocab validation failed: %w", err)
	}

	grouped := make(map[string][]map[string]any)
	for _, edge := range result.GetEdges() {
		relType := edgeTypeToRelType(edge.GetType())
		props := make(map[string]any, len(edge.GetProperties())+2)
		for k, v := range edge.GetProperties() {
			props[k] = v
		}
		setDefaultEdgeProps(props)
		grouped[relType] = append(grouped[relType], map[string]any{
			"source_id":  edge.GetSourceId(),
			"target_id":  edge.GetTargetId(),
			"props":      props,
			"project_id": projectID,
		})
	}

	relTypes := make([]string, 0, len(grouped))
	for relType := range grouped {
		relTypes = append(relTypes, relType)
	}
	slices.Sort(relTypes)

	totalBatches := 0
	for _, relType := range relTypes {
		totalBatches += batchCount(len(grouped[relType]), edgeBatchSize)
	}
	completedBatches := 0

	for _, relType := range relTypes {
		query := fmt.Sprintf(`
			UNWIND $rows AS row
			MATCH (source:Entity {id: row.source_id, project_id: row.project_id})
			MATCH (target:Entity {id: row.target_id, project_id: row.project_id})
			CREATE (source)-[r:%s]->(target)
			SET r = row.props
		`, relType)
		if err := c.writeBatches(ctx, query, grouped[relType], edgeBatchSize, func(done int, rows int) {
			completedBatches += done
			metrics.GraphEdgesWritten.WithLabelValues(relType).Add(float64(rows))
			emitWriteProgress(report, WriteProgress{
				Stage:     WriteStageEdges,
				Completed: completedBatches,
				Total:     totalBatches,
			})
		}); err != nil {
			return fmt.Errorf("failed to write %s edges: %w", relType, err)
		}
	}

	return nil
}

// validateEdgeVocabulary 校验边集合并对 result.Edges 做"orphan endpoint"清洗：
//
//   - 端点缺失的边（source/target 节点不在 batch 中）→ 静默 drop + 累计 log
//     这种边来自合成路径（SSA/callgraph/dataflow），可能引用未在本批 emit 的
//     节点（如 deps 内 unexported 类型的 method、interface 方法节点暂未补、被
//     C3 FreeNonRootSyntax 释放掉 syntax 的 deps）。它们不是 SHACL 违规，
//     只是数据完整性不足；让整次写入失败成本太高。prometheus 实测因合成器
//     引用 util/netconnlimit.sharedLimitListener / web/api/v1.alertmanagerRetrieverAdapter
//     等私有类型的方法触发。v1.3 可考虑补 interface method 节点 + deps stub method
//     节点彻底消灭 orphan，本次先按"丢弃 + 监控"兜底。
//
//   - SHACL strong-edge / cardinality / 节点类型约束违规 → 仍 fail-fast（保 ADR-0004 契约底线）
func validateEdgeVocabulary(result *irv1.AnalysisResult) error {
	nodeIDToType := make(map[string]irv1.NodeType, len(result.GetNodes()))
	for _, node := range result.GetNodes() {
		nodeIDToType[node.GetId()] = node.GetType()
	}

	kept := make([]*irv1.Edge, 0, len(result.GetEdges()))
	var orphanSrc, orphanDst int
	for _, edge := range result.GetEdges() {
		if _, ok := nodeIDToType[edge.GetSourceId()]; !ok {
			orphanSrc++
			continue
		}
		if _, ok := nodeIDToType[edge.GetTargetId()]; !ok {
			orphanDst++
			continue
		}
		kept = append(kept, edge)
	}
	if dropped := orphanSrc + orphanDst; dropped > 0 {
		slog.Warn("dropped orphan edges (endpoint missing from node batch)",
			"orphan_source", orphanSrc,
			"orphan_target", orphanDst,
			"dropped", dropped,
			"original", len(result.GetEdges()),
			"kept", len(kept))
	}
	result.Edges = kept

	if err := ValidateBatchOutDegree(result.GetEdges()); err != nil {
		return fmt.Errorf("invalid edge batch out-degree: %w", err)
	}

	for _, edge := range result.GetEdges() {
		srcType := nodeIDToType[edge.GetSourceId()]
		dstType := nodeIDToType[edge.GetTargetId()]
		if err := ValidateEdgeWithEndpoints(edge.GetType(), srcType, dstType); err != nil {
			return fmt.Errorf("invalid edge type for %s -> %s: %w", edge.GetSourceId(), edge.GetTargetId(), err)
		}
	}

	return nil
}

func (c *Client) writeBatches(ctx context.Context, query string, rows []map[string]any, batchSize int, onBatch func(int, int), extraParams ...map[string]any) error {
	for start := 0; start < len(rows); start += batchSize {
		end := min(start+batchSize, len(rows))
		batch := rows[start:end]

		params := map[string]any{"rows": batch}
		for _, ep := range extraParams {
			for k, v := range ep {
				params[k] = v
			}
		}

		_, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
			result, err := tx.Run(ctx, query, params)
			if err != nil {
				return nil, err
			}
			_, err = result.Consume(ctx)
			return nil, err
		})
		if err != nil {
			return err
		}
		if onBatch != nil {
			onBatch(1, len(batch))
		}
	}
	return nil
}

func batchCount(size, batchSize int) int {
	if size == 0 {
		return 0
	}
	return (size + batchSize - 1) / batchSize
}

func emitWriteProgress(report func(WriteProgress), progress WriteProgress) {
	if report != nil {
		report(progress)
	}
}

func (c *Client) countProjectNodes(ctx context.Context, projectID string) (int, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId
			RETURN count(n) AS total
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		total, _ := record.Get("total")
		switch v := total.(type) {
		case int64:
			return int(v), nil
		case int:
			return v, nil
		default:
			return 0, fmt.Errorf("unexpected count type %T", total)
		}
	})
	if err != nil {
		return 0, err
	}
	return result.(int), nil
}

func (c *Client) deleteProjectBatch(ctx context.Context, projectID string, limit int) (int, error) {
	result, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId
			WITH n LIMIT $limit
			DETACH DELETE n
			RETURN count(*) AS deleted
		`, map[string]any{
			"projectId": projectID,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		deleted, _ := record.Get("deleted")
		switch v := deleted.(type) {
		case int64:
			return int(v), nil
		case int:
			return v, nil
		default:
			return 0, fmt.Errorf("unexpected deleted count type %T", deleted)
		}
	})
	if err != nil {
		return 0, err
	}
	return result.(int), nil
}

// nodeTypeToLabel converts a NodeType to a Neo4j label.
// coerceProperties converts string property values to native Go types
// (int, bool) where possible, so Neo4j stores them as native types
// instead of strings. This enables numeric sorting and boolean filtering.
func coerceProperties(props map[string]any) {
	for k, v := range props {
		s, ok := v.(string)
		if !ok {
			continue
		}
		// Boolean coercion
		if s == "true" {
			props[k] = true
			continue
		}
		if s == "false" {
			props[k] = false
			continue
		}
		// Known numeric property names — coerce to int
		switch k {
		case "method_count", "field_count", "file_count",
			"param_count", "result_count", "line_count",
			"instruction_count", "complexity", "index",
			"iota_value":
			if n, err := parseInt64(s); err == nil {
				props[k] = n
			}
		}
	}
}

func parseInt64(s string) (int64, error) {
	var n int64
	for _, c := range s {
		if c < '0' || c > '9' {
			return 0, fmt.Errorf("not a number")
		}
		n = n*10 + int64(c-'0')
	}
	return n, nil
}

func setDefaultEdgeProps(props map[string]any) {
	if v, ok := props["provenance"]; !ok || v == nil || v == "" {
		props["provenance"] = "static"
	}
	if v, ok := props["confidence"]; !ok || v == nil || v == "" {
		props["confidence"] = 1.0
	}
}

func nodeTypeToLabel(nodeType irv1.NodeType) (string, error) {
	switch nodeType {
	case irv1.NodeType_NODE_TYPE_PACKAGE:
		return "Package", nil
	case irv1.NodeType_NODE_TYPE_FILE:
		return "File", nil
	case irv1.NodeType_NODE_TYPE_CLASS:
		return "Class", nil
	case irv1.NodeType_NODE_TYPE_STRUCT:
		return "Struct", nil
	case irv1.NodeType_NODE_TYPE_INTERFACE:
		return "Interface", nil
	case irv1.NodeType_NODE_TYPE_FUNCTION:
		return "Function", nil
	case irv1.NodeType_NODE_TYPE_METHOD:
		return "Method", nil
	case irv1.NodeType_NODE_TYPE_VARIABLE:
		return "Variable", nil
	case irv1.NodeType_NODE_TYPE_CONSTANT:
		return "Constant", nil
	case irv1.NodeType_NODE_TYPE_ENUM:
		return "Enum", nil
	case irv1.NodeType_NODE_TYPE_TYPE_ALIAS:
		return "TypeAlias", nil
	case irv1.NodeType_NODE_TYPE_FIELD:
		return "Field", nil
	case irv1.NodeType_NODE_TYPE_PARAMETER:
		return "Parameter", nil
	case irv1.NodeType_NODE_TYPE_BASIC_BLOCK:
		return "BasicBlock", nil
	case irv1.NodeType_NODE_TYPE_MODULE:
		return "Module", nil
	case irv1.NodeType_NODE_TYPE_NAMED_TYPE:
		return "NamedType", nil
	case irv1.NodeType_NODE_TYPE_RESULT:
		return "Result", nil
	case irv1.NodeType_NODE_TYPE_TYPE_PARAM:
		return "TypeParam", nil
	default:
		return "", fmt.Errorf("NodeType %s has no Neo4j label mapping", nodeType.String())
	}
}

// edgeTypeToRelType converts an EdgeType to a Neo4j relationship type.
func edgeTypeToRelType(edgeType irv1.EdgeType) string {
	return RelationName(edgeType)
}
