package graph

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// ──────────────────────────────────────────────
// Analysis API handlers
// ──────────────────────────────────────────────

// ListPackages returns all packages in a project.
func (h *Handler) ListPackages(c *gin.Context) {
	projectID, reader, ok := h.resolveNavigationProject(c)
	if !ok {
		return
	}
	filter := c.Query("filter")
	result, err := reader.ListPackages(c.Request.Context(), projectID.String(), filter)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// ListPackageContents returns declarations in a package.
func (h *Handler) ListPackageContents(c *gin.Context) {
	projectID, reader, ok := h.resolveNavigationProject(c)
	if !ok {
		return
	}
	pkgPath := c.Query("package")
	if pkgPath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "package query parameter required"})
		return
	}
	kind := c.Query("kind")
	result, err := reader.ListPackageContents(c.Request.Context(), projectID.String(), pkgPath, kind)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetEntityDetail returns comprehensive detail for a single entity.
func (h *Handler) GetEntityDetail(c *gin.Context) {
	projectID, reader, ok := h.resolveNavigationProject(c)
	if !ok {
		return
	}
	entityID := c.Query("entity_id")
	if entityID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "entity_id query parameter required"})
		return
	}
	result, err := reader.EntityDetail(c.Request.Context(), projectID.String(), entityID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetFileDeclarations returns all declarations in a file.
func (h *Handler) GetFileDeclarations(c *gin.Context) {
	projectID, reader, ok := h.resolveNavigationProject(c)
	if !ok {
		return
	}
	filePath := c.Query("file")
	if filePath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "file query parameter required"})
		return
	}
	result, err := reader.FileDeclarations(c.Request.Context(), projectID.String(), filePath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetPackageImports returns import relationships for a package.
func (h *Handler) GetPackageImports(c *gin.Context) {
	projectID, reader, ok := h.resolveDependencyProject(c)
	if !ok {
		return
	}
	pkgPath := c.Query("package")
	if pkgPath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "package query parameter required"})
		return
	}
	direction := c.DefaultQuery("direction", "both")
	result, err := reader.PackageImports(c.Request.Context(), projectID.String(), pkgPath, direction)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetTransitiveDeps returns transitive dependencies of a package.
func (h *Handler) GetTransitiveDeps(c *gin.Context) {
	projectID, reader, ok := h.resolveDependencyProject(c)
	if !ok {
		return
	}
	pkgPath := c.Query("package")
	if pkgPath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "package query parameter required"})
		return
	}
	maxDepth, _ := strconv.Atoi(c.DefaultQuery("max_depth", "10"))
	result, err := reader.TransitiveDeps(c.Request.Context(), projectID.String(), pkgPath, maxDepth)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// DetectCircularDeps detects circular package dependencies.
func (h *Handler) DetectCircularDeps(c *gin.Context) {
	projectID, reader, ok := h.resolveDependencyProject(c)
	if !ok {
		return
	}
	result, err := reader.CircularDeps(c.Request.Context(), projectID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"cycles": result})
}

// GetCallers returns upstream callers of a function.
func (h *Handler) GetCallers(c *gin.Context) {
	projectID, reader, ok := h.resolveCallGraphProject(c)
	if !ok {
		return
	}
	funcID := c.Query("function_id")
	if funcID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "function_id query parameter required"})
		return
	}
	maxDepth, _ := strconv.Atoi(c.DefaultQuery("max_depth", "3"))
	result, err := reader.Callers(c.Request.Context(), projectID.String(), funcID, maxDepth)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetCallees returns downstream callees of a function.
func (h *Handler) GetCallees(c *gin.Context) {
	projectID, reader, ok := h.resolveCallGraphProject(c)
	if !ok {
		return
	}
	funcID := c.Query("function_id")
	if funcID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "function_id query parameter required"})
		return
	}
	maxDepth, _ := strconv.Atoi(c.DefaultQuery("max_depth", "3"))
	result, err := reader.Callees(c.Request.Context(), projectID.String(), funcID, maxDepth)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetCallPath finds the shortest call path between two functions.
func (h *Handler) GetCallPath(c *gin.Context) {
	projectID, reader, ok := h.resolveCallGraphProject(c)
	if !ok {
		return
	}
	fromID := c.Query("from")
	toID := c.Query("to")
	if fromID == "" || toID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "from and to query parameters required"})
		return
	}
	maxDepth, _ := strconv.Atoi(c.DefaultQuery("max_depth", "15"))
	result, err := reader.CallPath(c.Request.Context(), projectID.String(), fromID, toID, maxDepth)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetCallHotspots returns the most-called functions.
func (h *Handler) GetCallHotspots(c *gin.Context) {
	projectID, reader, ok := h.resolveCallGraphProject(c)
	if !ok {
		return
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	result, err := reader.CallHotspots(c.Request.Context(), projectID.String(), limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// AnalyzeImpact evaluates the impact of modifying an entity.
func (h *Handler) AnalyzeImpact(c *gin.Context) {
	projectID, reader, ok := h.resolveEntityRelationProject(c)
	if !ok {
		return
	}
	entityID := c.Query("entity_id")
	if entityID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "entity_id query parameter required"})
		return
	}
	maxDepth, _ := strconv.Atoi(c.DefaultQuery("max_depth", "3"))
	result, err := reader.Impact(c.Request.Context(), projectID.String(), entityID, maxDepth)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetImplementations returns all types implementing an interface.
func (h *Handler) GetImplementations(c *gin.Context) {
	projectID, reader, ok := h.resolveEntityRelationProject(c)
	if !ok {
		return
	}
	ifaceID := c.Query("interface_id")
	if ifaceID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "interface_id query parameter required"})
		return
	}
	result, err := reader.Implementations(c.Request.Context(), projectID.String(), ifaceID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetInterfacesOf returns all interfaces implemented by a type.
func (h *Handler) GetInterfacesOf(c *gin.Context) {
	projectID, reader, ok := h.resolveEntityRelationProject(c)
	if !ok {
		return
	}
	typeID := c.Query("type_id")
	if typeID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "type_id query parameter required"})
		return
	}
	result, err := reader.InterfacesOf(c.Request.Context(), projectID.String(), typeID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetFieldAccess returns read/write access for a field or variable.
func (h *Handler) GetFieldAccess(c *gin.Context) {
	projectID, reader, ok := h.resolveEntityRelationProject(c)
	if !ok {
		return
	}
	fieldID := c.Query("field_id")
	if fieldID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "field_id query parameter required"})
		return
	}
	result, err := reader.FieldAccess(c.Request.Context(), projectID.String(), fieldID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// DetectWriteConflicts finds fields written by multiple functions.
func (h *Handler) DetectWriteConflicts(c *gin.Context) {
	projectID, reader, ok := h.resolveQualityProject(c)
	if !ok {
		return
	}
	result, err := reader.WriteConflicts(c.Request.Context(), projectID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetComplexityReport returns functions ranked by cyclomatic complexity.
func (h *Handler) GetComplexityReport(c *gin.Context) {
	projectID, reader, ok := h.resolveQualityProject(c)
	if !ok {
		return
	}
	minCx, _ := strconv.Atoi(c.DefaultQuery("min_complexity", "5"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
	result, err := reader.ComplexityReport(c.Request.Context(), projectID.String(), minCx, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// DetectDeadCode finds exported functions with no callers.
func (h *Handler) DetectDeadCode(c *gin.Context) {
	projectID, reader, ok := h.resolveQualityProject(c)
	if !ok {
		return
	}
	var excludePatterns []string
	if ep := c.Query("exclude"); ep != "" {
		excludePatterns = strings.Split(ep, ",")
	}
	result, err := reader.DeadCode(c.Request.Context(), projectID.String(), excludePatterns)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetCouplingReport returns package coupling metrics.
func (h *Handler) GetCouplingReport(c *gin.Context) {
	projectID, reader, ok := h.resolveDependencyProject(c)
	if !ok {
		return
	}
	result, err := reader.CouplingReport(c.Request.Context(), projectID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetGoroutineLaunches returns goroutine launch points.
func (h *Handler) GetGoroutineLaunches(c *gin.Context) {
	projectID, reader, ok := h.resolveQualityProject(c)
	if !ok {
		return
	}
	result, err := reader.GoroutineLaunches(c.Request.Context(), projectID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// ListSnapshots returns all analysis snapshots for a project.
func (h *Handler) ListSnapshots(c *gin.Context) {
	projectID, reader, ok := h.resolveSnapshotProject(c)
	if !ok {
		return
	}
	result, err := reader.ListSnapshots(c.Request.Context(), projectID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

// GetSnapshotDiff returns the diff (added/removed/modified entities) between
// two snapshots of the same project (M7-A 时间滑块）.
//
// Query params:
//   - from: snapshot id (older)
//   - to:   snapshot id (newer)
//
// 既存 neo4j.GetSnapshotDiff 接受 oldTime / newTime；这里用 ListSnapshots 把
// snapshot id 解析成对应的 created_at，再委派给已有 diff 实现，避免重复 Cypher。
func (h *Handler) GetSnapshotDiff(c *gin.Context) {
	projectID, reader, ok := h.resolveSnapshotProject(c)
	if !ok {
		return
	}
	fromID := c.Query("from")
	toID := c.Query("to")
	if fromID == "" || toID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "from and to query params are required"})
		return
	}
	if fromID == toID {
		c.JSON(http.StatusOK, gin.H{"old_snapshot_id": fromID, "new_snapshot_id": toID, "added": []any{}, "removed": []any{}, "modified": []any{}})
		return
	}
	snaps, err := reader.ListSnapshots(c.Request.Context(), projectID.String())
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	var fromTime, toTime *time.Time
	for i := range snaps {
		s := snaps[i]
		if s.ID == fromID {
			t := s.CreatedAt
			fromTime = &t
		}
		if s.ID == toID {
			t := s.CreatedAt
			toTime = &t
		}
	}
	if fromTime == nil || toTime == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "snapshot not found"})
		return
	}
	// 调用 Cypher 时确保 oldTime <= newTime（diff 语义 added/modified 依赖单向时间窗）
	if fromTime.After(*toTime) {
		fromTime, toTime = toTime, fromTime
	}
	diff, err := reader.SnapshotDiff(c.Request.Context(), projectID.String(), *fromTime, *toTime)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: err.Error()})
		return
	}
	diff.OldSnapshotID = fromID
	diff.NewSnapshotID = toID
	c.JSON(http.StatusOK, diff)
}

// ──────────────────────────────────────────────
// Helper: resolve project and get graph snapshot reader
// ──────────────────────────────────────────────

func (h *Handler) resolveSnapshotProject(c *gin.Context) (uuid.UUID, query.SnapshotReader, bool) {
	projectID, ok := h.resolveProjectID(c)
	if !ok {
		return uuid.Nil, nil, false
	}

	reader := h.service.snapshotReader
	if reader == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return uuid.Nil, nil, false
	}

	return projectID, reader, true
}

func (h *Handler) resolveQualityProject(c *gin.Context) (uuid.UUID, query.QualityReader, bool) {
	projectID, ok := h.resolveProjectID(c)
	if !ok {
		return uuid.Nil, nil, false
	}

	reader := h.service.qualityReader
	if reader == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return uuid.Nil, nil, false
	}

	return projectID, reader, true
}

func (h *Handler) resolveEntityRelationProject(c *gin.Context) (uuid.UUID, query.EntityRelationReader, bool) {
	projectID, ok := h.resolveProjectID(c)
	if !ok {
		return uuid.Nil, nil, false
	}

	reader := h.service.entityRelationReader
	if reader == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return uuid.Nil, nil, false
	}

	return projectID, reader, true
}

func (h *Handler) resolveCallGraphProject(c *gin.Context) (uuid.UUID, query.CallGraphReader, bool) {
	projectID, ok := h.resolveProjectID(c)
	if !ok {
		return uuid.Nil, nil, false
	}

	reader := h.service.callGraphReader
	if reader == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return uuid.Nil, nil, false
	}

	return projectID, reader, true
}

func (h *Handler) resolveDependencyProject(c *gin.Context) (uuid.UUID, query.DependencyReader, bool) {
	projectID, ok := h.resolveProjectID(c)
	if !ok {
		return uuid.Nil, nil, false
	}

	reader := h.service.dependencyReader
	if reader == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return uuid.Nil, nil, false
	}

	return projectID, reader, true
}

func (h *Handler) resolveNavigationProject(c *gin.Context) (uuid.UUID, query.NavigationReader, bool) {
	projectID, ok := h.resolveProjectID(c)
	if !ok {
		return uuid.Nil, nil, false
	}

	reader := h.service.navigationReader
	if reader == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return uuid.Nil, nil, false
	}

	return projectID, reader, true
}

func (h *Handler) resolveProjectID(c *gin.Context) (uuid.UUID, bool) {
	_, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, false
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return uuid.Nil, false
	}

	return projectID, true
}
