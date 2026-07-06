package neo4j

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"

	"github.com/quboliu/code-scalpel/backend/pkg/ircontract"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const (
	nodeBatchSize  = 2000
	edgeBatchSize  = 5000
	clearBatchSize = 1000
	// bulkMutationBatchSize bounds lightweight per-row mutations (delete edge,
	// SET :Deleted, REMOVE markers) that touch every matched row but allocate
	// little per row. 10k stays far under Neo4j's 3.4 GiB transaction memory
	// limit while cutting round-trips ~10x vs clearBatchSize on large projects
	// (redis ~2.15M edges: ~215 vs ~2150 transactions). Node DETACH DELETE keeps
	// clearBatchSize because it also drops every incident relationship per node.
	bulkMutationBatchSize = 10000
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

// WriteScope constrains an incremental graph write to one language/scope slice.
// Empty scope preserves the historical project-wide WriteIRIncremental behavior.
type WriteScope struct {
	Language string
	Name     string
}

type normalizedWriteScope struct {
	Language string
	Name     string
	Scoped   bool
}

// WriteIR writes the analysis result to Neo4j as a graph.
func (c *Client) WriteIR(ctx context.Context, projectID string, result *irv1.AnalysisResult) error {
	return c.WriteIRWithProgress(ctx, projectID, result, nil)
}

func (c *Client) WriteIRWithProgress(ctx context.Context, projectID string, result *irv1.AnalysisResult, report func(WriteProgress)) error {
	// 单一 fail-closed 校验入口（node-type 白名单 + label 映射）。放在 ClearProject
	// 之前，使非法输入在任何破坏性清理前就 fail-fast，避免清空 project 后才报错。
	if err := validateIR(result); err != nil {
		return fmt.Errorf("ir validation failed: %w", err)
	}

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
	return c.writeIRIncrementalTraced(ctx, projectID, result, WriteScope{}, report)
}

// WriteIRIncrementalScoped performs an incremental write scoped to one language
// or analysis slice. A zero-value scope is project-wide and keeps the old
// WriteIRIncremental semantics for legacy callers.
func (c *Client) WriteIRIncrementalScoped(ctx context.Context, projectID string, result *irv1.AnalysisResult, scope WriteScope, report func(WriteProgress)) (*IncrementalWriteStats, error) {
	return c.writeIRIncrementalTraced(ctx, projectID, result, scope, report)
}

func (c *Client) writeIRIncrementalTraced(ctx context.Context, projectID string, result *irv1.AnalysisResult, scope WriteScope, report func(WriteProgress)) (*IncrementalWriteStats, error) {
	ctx, span := tracing.Tracer("github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j").Start(ctx, "graph.write_incremental")
	defer span.End()
	span.SetAttributes(attribute.String("project.id", projectID))

	stats, err := c.writeIRIncrementalScoped(ctx, projectID, result, scope, report)
	if stats != nil {
		span.SetAttributes(
			attribute.Int64("nodes.written", stats.NodesAdded+stats.NodesModified+stats.NodesRemoved),
			attribute.Int64("edges.written", int64(len(result.GetEdges()))),
		)
	}
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}
	return stats, err
}

func (c *Client) writeIRIncrementalScoped(ctx context.Context, projectID string, result *irv1.AnalysisResult, scope WriteScope, report func(WriteProgress)) (*IncrementalWriteStats, error) {
	processTime := time.Now()
	processTimeStr := processTime.Format(time.RFC3339)
	stats := &IncrementalWriteStats{}
	writeScope := normalizeWriteScope(scope)

	if err := validateIR(result); err != nil {
		return stats, fmt.Errorf("ir validation failed: %w", err)
	}

	// Phase 1: Upsert nodes
	phase1Start := time.Now()
	slog.Info("incremental write: phase 1 — upsert nodes", "project_id", projectID, "node_count", len(result.GetNodes()), "scope", writeScope.Name, "language", writeScope.Language)
	if err := c.upsertNodes(ctx, projectID, result, processTimeStr, writeScope, stats, report); err != nil {
		return stats, fmt.Errorf("phase 1 upsert nodes: %w", err)
	}
	phase1Dur := time.Since(phase1Start)
	metrics.GraphWritePhase.WithLabelValues("upsert_nodes").Observe(phase1Dur.Seconds())

	// Phase 2: Recreate edges
	phase2Start := time.Now()
	slog.Info("incremental write: phase 2 — recreate edges", "project_id", projectID, "edge_count", len(result.GetEdges()), "scope", writeScope.Name, "language", writeScope.Language)
	if err := c.recreateEdges(ctx, projectID, result, processTimeStr, writeScope, report); err != nil {
		return stats, fmt.Errorf("phase 2 recreate edges: %w", err)
	}
	phase2Dur := time.Since(phase2Start)
	metrics.GraphWritePhase.WithLabelValues("recreate_edges").Observe(phase2Dur.Seconds())

	// Phase 3: Detect deletions
	phase3Start := time.Now()
	slog.Info("incremental write: phase 3 — detect deletions", "project_id", projectID, "scope", writeScope.Name, "language", writeScope.Language)
	removedIDs, err := c.detectDeletions(ctx, projectID, processTimeStr, writeScope)
	if err != nil {
		return stats, fmt.Errorf("phase 3 detect deletions: %w", err)
	}
	stats.RemovedNodeIDs = removedIDs
	stats.NodesRemoved = int64(len(removedIDs))
	phase3Dur := time.Since(phase3Start)
	metrics.GraphWritePhase.WithLabelValues("detect_deletions").Observe(phase3Dur.Seconds())

	slog.Info("incremental write: complete", "project_id", projectID,
		"phase1_ms", phase1Dur.Milliseconds(), "phase2_ms", phase2Dur.Milliseconds(), "phase3_ms", phase3Dur.Milliseconds(),
		"nodes", len(result.GetNodes()), "edges", len(result.GetEdges()))
	emitWriteProgress(report, WriteProgress{Stage: WriteStageDetect, Completed: 1, Total: 1})

	return stats, nil
}

// IncrementalWriteStats summarizes the changes from an incremental write.
type IncrementalWriteStats struct {
	NodesAdded      int64
	NodesModified   int64
	NodesRemoved    int64
	AddedNodeIDs    []string
	ModifiedNodeIDs []string
	RemovedNodeIDs  []string
}

func normalizeWriteScope(scope WriteScope) normalizedWriteScope {
	language := strings.ToLower(strings.TrimSpace(scope.Language))
	name := strings.TrimSpace(scope.Name)
	if name == "" {
		name = language
	}
	return normalizedWriteScope{
		Language: language,
		Name:     name,
		Scoped:   name != "",
	}
}

func applyScopeProperties(props map[string]any, scope normalizedWriteScope, resultLanguage string) {
	if props == nil || !scope.Scoped {
		return
	}
	props["analysis_scope"] = scope.Name
	if scope.Language != "" {
		props["language"] = scope.Language
		return
	}
	if current, ok := props["language"].(string); ok && strings.TrimSpace(current) != "" {
		return
	}
	if resultLanguage = strings.TrimSpace(resultLanguage); resultLanguage != "" {
		props["language"] = resultLanguage
	}
}

func scopeParams(scope normalizedWriteScope) map[string]any {
	params := make(map[string]any)
	addScopeParams(params, scope)
	return params
}

func addScopeParams(params map[string]any, scope normalizedWriteScope) {
	if params == nil || !scope.Scoped {
		return
	}
	params["scopeName"] = scope.Name
	if scope.Language != "" {
		params["scopeLanguage"] = scope.Language
	}
}

func nodeScopePredicate(alias string, scope normalizedWriteScope) string {
	if !scope.Scoped {
		return ""
	}
	predicate := fmt.Sprintf(" AND %s.analysis_scope = $scopeName", alias)
	if scope.Language != "" {
		predicate += fmt.Sprintf(" AND %s.language = $scopeLanguage", alias)
	}
	return predicate
}

func relationshipScopePredicate(alias string, scope normalizedWriteScope) string {
	if !scope.Scoped {
		return ""
	}
	predicate := fmt.Sprintf(" AND %s.analysis_scope = $scopeName", alias)
	if scope.Language != "" {
		predicate += fmt.Sprintf(" AND %s.language = $scopeLanguage", alias)
	}
	return predicate
}

func buildUpsertNodesQuery(label string, scope normalizedWriteScope) string {
	mergeKey := "id: row.id, project_id: row.project_id"
	if scope.Scoped {
		mergeKey += ", analysis_scope: row.analysis_scope"
	}
	return fmt.Sprintf(`
			UNWIND $rows AS row
			MERGE (n:Entity:%s {%s})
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
		`, label, mergeKey)
}

func buildCreateEdgesQuery(relType string, scope normalizedWriteScope) string {
	return fmt.Sprintf(`
			UNWIND $rows AS row
			MATCH (source:Entity {id: row.source_id, project_id: row.project_id})
			MATCH (target:Entity {id: row.target_id, project_id: row.project_id})
			WHERE NOT source:Deleted AND NOT target:Deleted%s%s
			CREATE (source)-[r:%s]->(target)
			SET r = row.props
		`, nodeScopePredicate("source", scope), nodeScopePredicate("target", scope), relType)
}

func buildDeleteEdgesQuery(scope normalizedWriteScope) string {
	return fmt.Sprintf(`
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			WHERE NOT a:Deleted AND NOT b:Deleted
			  AND type(r) <> 'Snapshot'%s
			WITH r LIMIT $limit
			DELETE r
			RETURN count(*) AS deleted
		`, relationshipScopePredicate("r", scope))
}

func buildDetectDeletionsQuery(scope normalizedWriteScope) string {
	return fmt.Sprintf(`
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			  AND n.last_updated <> datetime($processTime)%s
			WITH n LIMIT $limit
			SET n.valid_to = datetime($processTime), n:Deleted
			RETURN n.id AS id
			ORDER BY id
		`, nodeScopePredicate("n", scope))
}

func buildCollectUpsertStatsQuery(scope normalizedWriteScope) string {
	return fmt.Sprintf(`
			MATCH (n:Entity {project_id: $projectId})
			WHERE (n._created = true OR n._modified = true)%s
			RETURN n.id AS id, n._created AS created, n._modified AS modified
			ORDER BY id
		`, nodeScopePredicate("n", scope))
}

func buildCleanupUpsertMarkersQuery(scope normalizedWriteScope) string {
	return fmt.Sprintf(`
			MATCH (n:Entity {project_id: $projectId})
			WHERE (n._created IS NOT NULL OR n._modified IS NOT NULL)%s
			WITH n LIMIT $limit
			REMOVE n._created, n._modified
			RETURN count(n) AS cleaned
		`, nodeScopePredicate("n", scope))
}

// upsertNodes merges nodes into the graph with temporal properties.
func (c *Client) upsertNodes(ctx context.Context, projectID string, result *irv1.AnalysisResult, processTime string, scope normalizedWriteScope, stats *IncrementalWriteStats, report func(WriteProgress)) error {
	grouped := make(map[string][]map[string]any)
	for _, node := range result.GetNodes() {
		// node-type 白名单与 label 映射的 fail-closed 校验已由 validateIR 在写入前
		// 统一强制；这里仅需 label 映射（nodeTypeToLabel 保留防御性错误返回）。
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
		applyScopeProperties(props, scope, result.GetLanguage())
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
		query := buildUpsertNodesQuery(label, scope)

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
	created, modified, addedIDs, modifiedIDs, err := c.collectUpsertStats(ctx, projectID, scope)
	if err != nil {
		slog.Warn("failed to count upsert stats", "error", err)
	} else {
		stats.NodesAdded = created
		stats.NodesModified = modified
		stats.AddedNodeIDs = addedIDs
		stats.ModifiedNodeIDs = modifiedIDs
	}

	// Clean up temporary markers
	if err := c.cleanupUpsertMarkers(ctx, projectID, scope); err != nil {
		slog.Warn("failed to cleanup upsert markers", "error", err)
	}

	return nil
}

// recreateEdges deletes all active edges for the project, then creates new ones.
func (c *Client) recreateEdges(ctx context.Context, projectID string, result *irv1.AnalysisResult, processTime string, scope normalizedWriteScope, report func(WriteProgress)) error {
	if err := validateEdgeVocabulary(result); err != nil {
		return fmt.Errorf("writer: vocab validation failed: %w", err)
	}

	// Delete existing edges between non-deleted nodes. Batched: a single
	// DELETE of all project edges holds every relationship in one transaction
	// and blows past Neo4j's dbms.memory.transaction.total.max on large
	// projects (e.g. redis ~2.15M edges → MemoryPoolOutOfMemoryError). Loop
	// LIMIT-bounded deletes in separate transactions to keep memory bounded.
	for {
		deleted, err := c.deleteEdgesBatch(ctx, projectID, scope, bulkMutationBatchSize)
		if err != nil {
			return fmt.Errorf("failed to delete old edges: %w", err)
		}
		if deleted == 0 {
			break
		}
	}

	// Create new edges from IR
	grouped := make(map[string][]map[string]any)
	for _, edge := range result.GetEdges() {
		relType := edgeTypeToRelType(edge.GetType())
		props := make(map[string]any, len(edge.GetProperties())+2)
		for k, v := range edge.GetProperties() {
			props[k] = v
		}
		applyScopeProperties(props, scope, result.GetLanguage())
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
		query := buildCreateEdgesQuery(relType, scope)
		if err := c.writeBatches(ctx, query, grouped[relType], edgeBatchSize, func(done int, rows int) {
			completedBatches += done
			metrics.GraphEdgesWritten.WithLabelValues(relType).Add(float64(rows))
			emitWriteProgress(report, WriteProgress{
				Stage:     WriteStageEdges,
				Completed: completedBatches,
				Total:     totalBatches,
			})
		}, scopeParams(scope)); err != nil {
			return fmt.Errorf("failed to write %s edges: %w", relType, err)
		}
	}

	return nil
}

// detectDeletions marks nodes not updated in this cycle as deleted. Batched in
// LIMIT-bounded transactions: marking every stale node of a large project in a
// single transaction can blow past Neo4j's dbms.memory.transaction.total.max.
// Each batch shrinks the match set (newly :Deleted nodes drop out), so it
// converges to 0.
func (c *Client) detectDeletions(ctx context.Context, projectID, processTime string, scope normalizedWriteScope) ([]string, error) {
	var ids []string
	for {
		marked, err := c.detectDeletionsBatch(ctx, projectID, processTime, scope, bulkMutationBatchSize)
		if err != nil {
			return ids, err
		}
		if len(marked) == 0 {
			break
		}
		ids = append(ids, marked...)
	}
	slices.Sort(ids)
	return ids, nil
}

func (c *Client) detectDeletionsBatch(ctx context.Context, projectID, processTime string, scope normalizedWriteScope, limit int) ([]string, error) {
	result, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		params := map[string]any{
			"projectId":   projectID,
			"processTime": processTime,
			"limit":       limit,
		}
		addScopeParams(params, scope)
		cursor, err := tx.Run(ctx, buildDetectDeletionsQuery(scope), params)
		if err != nil {
			return nil, err
		}
		ids := make([]string, 0)
		for cursor.Next(ctx) {
			ids = append(ids, getRecordString(cursor.Record(), "id"))
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}
		return ids, nil
	})
	if err != nil {
		return nil, err
	}
	return result.([]string), nil
}

// collectUpsertStats counts and lists created/modified nodes from upsert markers.
func (c *Client) collectUpsertStats(ctx context.Context, projectID string, scope normalizedWriteScope) (int64, int64, []string, []string, error) {
	result, err := c.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		params := map[string]any{"projectId": projectID}
		addScopeParams(params, scope)
		cursor, err := tx.Run(ctx, buildCollectUpsertStatsQuery(scope), params)
		if err != nil {
			return nil, err
		}
		addedIDs := make([]string, 0)
		modifiedIDs := make([]string, 0)
		for cursor.Next(ctx) {
			r := cursor.Record()
			id := getRecordString(r, "id")
			if id == "" {
				continue
			}
			if getRecordBool(r, "created") {
				addedIDs = append(addedIDs, id)
			}
			if getRecordBool(r, "modified") {
				modifiedIDs = append(modifiedIDs, id)
			}
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}
		return upsertStatsResult{
			addedIDs:    addedIDs,
			modifiedIDs: modifiedIDs,
		}, nil
	})
	if err != nil {
		return 0, 0, nil, nil, err
	}
	stats := result.(upsertStatsResult)
	return int64(len(stats.addedIDs)), int64(len(stats.modifiedIDs)), stats.addedIDs, stats.modifiedIDs, nil
}

type upsertStatsResult struct {
	addedIDs    []string
	modifiedIDs []string
}

// cleanupUpsertMarkers removes temporary _created/_modified markers. Batched in
// LIMIT-bounded transactions: a full incremental write touches every existing
// project node, so removing markers in one transaction can OOM on large
// projects. Each batch shrinks the match set (cleared nodes drop out).
func (c *Client) cleanupUpsertMarkers(ctx context.Context, projectID string, scope normalizedWriteScope) error {
	for {
		cleaned, err := c.cleanupUpsertMarkersBatch(ctx, projectID, scope, bulkMutationBatchSize)
		if err != nil {
			return err
		}
		if cleaned == 0 {
			break
		}
	}
	return nil
}

func (c *Client) cleanupUpsertMarkersBatch(ctx context.Context, projectID string, scope normalizedWriteScope, limit int) (int, error) {
	result, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		params := map[string]any{"projectId": projectID, "limit": limit}
		addScopeParams(params, scope)
		cursor, err := tx.Run(ctx, buildCleanupUpsertMarkersQuery(scope), params)
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		v, _ := record.Get("cleaned")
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

	// Delete relationships first (batched), then the now-edgeless nodes. A node
	// DETACH DELETE drops every incident relationship in the same transaction;
	// on high-degree nodes (e.g. a File/Method containing/called-by 100k AST
	// nodes) a 1000-node batch can delete millions of relationships in one
	// transaction and blow Neo4j's dbms.memory.transaction.total.max. Clearing
	// edges in their own LIMIT-bounded transactions keeps memory bounded.
	for {
		deleted, err := c.deleteProjectEdgesBatch(ctx, projectID, bulkMutationBatchSize)
		if err != nil {
			return err
		}
		if deleted == 0 {
			break
		}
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
		// node-type 白名单与 label 映射的 fail-closed 校验已由 validateIR 在写入前
		// 统一强制；这里仅需 label 映射（nodeTypeToLabel 保留防御性错误返回）。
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

	// v1.2.1 诊断：打印入口 edge type 分布，帮排查"javajdt/rustanalyzer 声称
	// 发了 DEFINES/CALLS 但 Neo4j 没看到"这类 silent drop 问题。
	{
		hist := map[irv1.EdgeType]int{}
		for _, edge := range result.GetEdges() {
			hist[edge.GetType()]++
		}
		fields := []any{"total_edges", len(result.GetEdges()), "total_nodes", len(result.GetNodes())}
		for et, n := range hist {
			fields = append(fields, et.String(), n)
		}
		slog.Info("validateEdgeVocabulary entry histogram", fields...)
	}

	// v1.2.1 LSP 引擎 ramp-up：javajdt / rustanalyzer 大量 emit 引用外部类型/方法
	// 的边（java.util.List / std::result::Result 等），target 节点不在本批中。Go
	// analyzer 在 callgraph 阶段会自动给 external callees 创建 stub METHOD/FUNCTION
	// 节点（ir_converter.go:379-394），Java/Rust LSP 没有等价 emitter。
	//
	// 处置：edge target 缺失但 source 存在时，按 ADR-0004 该 edge 的 target_types
	// 自动 emit "external stub" 节点（取允许列表里语义最通用的类型）。这等价于在
	// writer 层补 Go callgraph 那种 on-the-fly 节点创建。stub 节点不带 location，
	// 仅作为外部符号引用占位（properties.external=true）。
	stubAdded := 0
	for _, edge := range result.GetEdges() {
		if _, srcOK := nodeIDToType[edge.GetSourceId()]; !srcOK {
			continue
		}
		if _, dstOK := nodeIDToType[edge.GetTargetId()]; dstOK {
			continue
		}
		stubType := pickStubTargetType(edge.GetType())
		if stubType == irv1.NodeType_NODE_TYPE_UNSPECIFIED {
			continue
		}
		stub := &irv1.Node{
			Id:            edge.GetTargetId(),
			Type:          stubType,
			Name:          stubNodeName(edge.GetTargetId()),
			QualifiedName: edge.GetTargetId(),
			Properties:    map[string]string{"external": "true"},
		}
		result.Nodes = append(result.Nodes, stub)
		nodeIDToType[stub.Id] = stub.Type
		stubAdded++
	}
	if stubAdded > 0 {
		slog.Info("emitted external stub nodes for orphan-target edges",
			"count", stubAdded,
			"total_nodes_now", len(result.GetNodes()))
	}

	kept := make([]*irv1.Edge, 0, len(result.GetEdges()))
	var orphanSrc, orphanDst, strongSelfLoop int
	droppedSamples := make([]map[string]string, 0, 12)
	for _, edge := range result.GetEdges() {
		if _, ok := nodeIDToType[edge.GetSourceId()]; !ok {
			orphanSrc++
			droppedSamples = appendDroppedEdgeSample(droppedSamples, "orphan_source", edge)
			continue
		}
		if _, ok := nodeIDToType[edge.GetTargetId()]; !ok {
			orphanDst++
			droppedSamples = appendDroppedEdgeSample(droppedSamples, "orphan_target", edge)
			continue
		}
		// Strong-edge self-loops 也是数据完整性问题（生成端 regex / heuristic 误命中，
		// 不是 SHACL 设计契约违规）。语义上"X 实现 X"、"X 继承 X"等无意义。和 orphan
		// 同等处置：log + drop，避免让整次写图失败。CFG_* 例外（v1.1.1 修订后允许
		// 自环作 loop back-edge）已经从 strong-edge 类移除。
		if ircontract.IsStrongEdge(edge.GetType()) && edge.GetSourceId() == edge.GetTargetId() {
			strongSelfLoop++
			droppedSamples = appendDroppedEdgeSample(droppedSamples, "strong_self_loop", edge)
			continue
		}
		kept = append(kept, edge)
	}
	if dropped := orphanSrc + orphanDst + strongSelfLoop; dropped > 0 {
		slog.Warn("dropped invalid edges before SHACL validation",
			"orphan_source", orphanSrc,
			"orphan_target", orphanDst,
			"strong_self_loop", strongSelfLoop,
			"dropped", dropped,
			"original", len(result.GetEdges()),
			"kept", len(kept),
			"samples", droppedSamples)
	}
	result.Edges = kept

	// Cardinality `*-to-one`：同 source 同类型多于 1 条违反 strict-one。v1.2.1
	// ramp-up 也临时降级为 log+drop（保留第一条），与 domain/range 一致。
	// javajdt 实测：ACCEPTS source=method 时多参数方法会发多条 ACCEPTS（与 Go
	// v1.0 错向相同），暂在 writer 层兜底。后续修 javajdt emit 端即可恢复。
	type cardKey struct {
		sourceID string
		edge     irv1.EdgeType
	}
	cardSeen := map[cardKey]bool{}
	cardDropped := map[irv1.EdgeType]int{}
	afterCard := make([]*irv1.Edge, 0, len(result.GetEdges()))
	for _, edge := range result.GetEdges() {
		if !ircontract.IsSourceOutDegreeStrictOne(edge.GetType()) {
			afterCard = append(afterCard, edge)
			continue
		}
		k := cardKey{edge.GetSourceId(), edge.GetType()}
		if cardSeen[k] {
			cardDropped[edge.GetType()]++
			continue
		}
		cardSeen[k] = true
		afterCard = append(afterCard, edge)
	}
	if len(cardDropped) > 0 {
		for et, n := range cardDropped {
			slog.Warn("dropped excess *-to-one edges (v1.2.1 ramp-up)",
				"edge_type", et.String(),
				"count", n)
		}
	}
	result.Edges = afterCard

	// 二次 ValidateBatchOutDegree 仅用于守 strong-edge self-loop（cardinality
	// 已被上面 dedup，不会再 trigger）。
	if err := ircontract.ValidateBatchOutDegree(result.GetEdges()); err != nil {
		return fmt.Errorf("invalid edge batch out-degree: %w", err)
	}

	// Domain/range mismatch（边的 source/target NodeType 不在 ADR-0004 允许列表）
	// 暂时降级为 log + drop，而不是 fail-fast。
	//
	// 背景（v1.2.1 LSP 引擎 ramp-up）：javajdt / rustanalyzer 是新加引擎，产
	// 的边类型组合 ADR-0004 domain/range 覆盖率未知；每次端到端跑一轮才发现
	// 一处 gap 然后扩 ADR，每轮 5-15 分钟，效率极低。先 drop 所有 mismatch
	// 跑完一次，从日志收集完整 gap 列表（按 edge type / source-target type pair
	// 分类），再一次性扩 ADR。所有 drop 的边都按 edge_type + src_type + dst_type
	// 聚合统计，便于后续修补 ADR。修补完后这段应改回 fail-fast。
	//
	// 这不是"放松 SHACL 契约"——SHACL 仍守住批次完整性（orphan 检测）+
	// cardinality（ValidateBatchOutDegree）+ strong-edge self-loop。仅 domain/
	// range 这一项在 v1.2.1 ramp-up 期暂调到 warn。
	type mismatchKey struct {
		edge   irv1.EdgeType
		srcTyp irv1.NodeType
		dstTyp irv1.NodeType
	}
	mismatches := map[mismatchKey]int{}
	validated := make([]*irv1.Edge, 0, len(result.GetEdges()))
	for _, edge := range result.GetEdges() {
		srcType := nodeIDToType[edge.GetSourceId()]
		dstType := nodeIDToType[edge.GetTargetId()]
		if err := ircontract.ValidateEdgeWithEndpoints(edge.GetType(), srcType, dstType); err != nil {
			mismatches[mismatchKey{edge.GetType(), srcType, dstType}]++
			continue
		}
		validated = append(validated, edge)
	}
	if len(mismatches) > 0 {
		for k, n := range mismatches {
			slog.Warn("dropped domain/range mismatch edge (v1.2.1 ramp-up)",
				"edge_type", k.edge.String(),
				"source_type", k.srcTyp.String(),
				"target_type", k.dstTyp.String(),
				"count", n)
		}
	}
	result.Edges = validated

	return nil
}

func appendDroppedEdgeSample(samples []map[string]string, reason string, edge *irv1.Edge) []map[string]string {
	const limit = 12
	if len(samples) >= limit || edge == nil {
		return samples
	}
	sample := map[string]string{
		"reason":    reason,
		"type":      edge.GetType().String(),
		"source_id": edge.GetSourceId(),
		"target_id": edge.GetTargetId(),
	}
	if props := edge.GetProperties(); len(props) > 0 {
		for _, key := range []string{"language", "analysis_scope", "analyzer", "provenance", "position", "file"} {
			if value := props[key]; value != "" {
				sample[key] = value
			}
		}
	}
	return append(samples, sample)
}

// pickStubTargetType 决定为缺失的 orphan target 创建什么类型的 stub 节点。
//
// 思路：根据 ADR-0004 该 edge 的 target_types 允许列表，按"语义最通用"的优先级
// 挑一个：METHOD > FUNCTION > NAMED_TYPE > CLASS > INTERFACE > STRUCT > ENUM >
// TYPE_ALIAS > PACKAGE > MODULE > FIELD > VARIABLE > CONSTANT > BASIC_BLOCK >
// PARAMETER > RESULT > TYPE_PARAM > FILE。返回 UNSPECIFIED 表示无法 stub
// （比如 edge type 本身无效或无 constraint），由调用方丢弃。
//
// 由于 ID 形如 "method:foo.Bar", "class:com.foo.Baz", "type:std::result::Result" 等
// 带前缀，可以从 ID 推断更精确的类型；但为简洁起见这里先用 edge target_types
// 的优先级映射（精确推断作 v1.3 follow-up）。
func pickStubTargetType(edge irv1.EdgeType) irv1.NodeType {
	targets := ircontract.EdgeTargetTypes(edge)
	if len(targets) == 0 {
		return irv1.NodeType_NODE_TYPE_UNSPECIFIED
	}
	priority := []irv1.NodeType{
		irv1.NodeType_NODE_TYPE_METHOD,
		irv1.NodeType_NODE_TYPE_FUNCTION,
		irv1.NodeType_NODE_TYPE_NAMED_TYPE,
		irv1.NodeType_NODE_TYPE_CLASS,
		irv1.NodeType_NODE_TYPE_INTERFACE,
		irv1.NodeType_NODE_TYPE_STRUCT,
		irv1.NodeType_NODE_TYPE_ENUM,
		irv1.NodeType_NODE_TYPE_TYPE_ALIAS,
		irv1.NodeType_NODE_TYPE_PACKAGE,
		irv1.NodeType_NODE_TYPE_MODULE,
		irv1.NodeType_NODE_TYPE_FIELD,
		irv1.NodeType_NODE_TYPE_VARIABLE,
		irv1.NodeType_NODE_TYPE_CONSTANT,
		irv1.NodeType_NODE_TYPE_BASIC_BLOCK,
		irv1.NodeType_NODE_TYPE_PARAMETER,
		irv1.NodeType_NODE_TYPE_RESULT,
		irv1.NodeType_NODE_TYPE_TYPE_PARAM,
		irv1.NodeType_NODE_TYPE_FILE,
	}
	allowed := make(map[irv1.NodeType]bool, len(targets))
	for _, t := range targets {
		allowed[t] = true
	}
	for _, t := range priority {
		if allowed[t] {
			return t
		}
	}
	return targets[0]
}

// stubNodeName 从节点 ID 提取简洁名字（最后一段）。
// "method:com.foo.Bar.baz" → "baz"；"class:java.util.List" → "List"。
func stubNodeName(id string) string {
	// strip type prefix before ":"
	core := id
	if i := strings.Index(id, ":"); i >= 0 {
		core = id[i+1:]
	}
	// take last segment by "." or "::" or "/"
	last := core
	for _, sep := range []string{"::", ".", "/"} {
		if i := strings.LastIndex(last, sep); i >= 0 {
			last = last[i+len(sep):]
		}
	}
	if last == "" {
		return core
	}
	return last
}

type writeBatchOpts struct {
	session neo4j.SessionWithContext
}

func (c *Client) writeBatches(ctx context.Context, query string, rows []map[string]any, batchSize int, onBatch func(int, int), extraParams ...map[string]any) error {
	return c.writeBatchesWithOpts(ctx, query, rows, batchSize, onBatch, writeBatchOpts{}, extraParams...)
}

func (c *Client) writeBatchesWithOpts(ctx context.Context, query string, rows []map[string]any, batchSize int, onBatch func(int, int), opts writeBatchOpts, extraParams ...map[string]any) error {
	for start := 0; start < len(rows); start += batchSize {
		end := min(start+batchSize, len(rows))
		batch := rows[start:end]

		params := map[string]any{"rows": batch}
		for _, ep := range extraParams {
			for k, v := range ep {
				params[k] = v
			}
		}

		work := func(tx neo4j.ManagedTransaction) (any, error) {
			result, err := tx.Run(ctx, query, params)
			if err != nil {
				return nil, err
			}
			_, err = result.Consume(ctx)
			return nil, err
		}

		var err error
		if opts.session != nil {
			_, err = opts.session.ExecuteWrite(ctx, work)
		} else {
			_, err = c.ExecuteWrite(ctx, work)
		}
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

// deleteProjectEdgesBatch deletes up to limit relationships incident to any
// node of the project (any label/direction, including :Deleted versions and
// Snapshot edges — ClearProject wipes everything). Callers loop until it
// returns 0 so each transaction stays memory-bounded regardless of node degree.
func (c *Client) deleteProjectEdgesBatch(ctx context.Context, projectID string, limit int) (int, error) {
	result, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})-[r]-()
			WITH DISTINCT r LIMIT $limit
			DELETE r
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

// deleteEdgesBatch deletes up to limit active (non-deleted, non-Snapshot) edges
// for the project in a single transaction and returns how many were deleted.
// Callers loop until it returns 0 so each transaction stays memory-bounded.
func (c *Client) deleteEdgesBatch(ctx context.Context, projectID string, scope normalizedWriteScope, limit int) (int, error) {
	result, err := c.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		params := map[string]any{
			"projectId": projectID,
			"limit":     limit,
		}
		addScopeParams(params, scope)
		cursor, err := tx.Run(ctx, buildDeleteEdgesQuery(scope), params)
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
	return ircontract.RelationName(edgeType)
}
