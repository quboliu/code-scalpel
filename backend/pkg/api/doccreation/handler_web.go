package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// RunPlanWebSearch handles POST /doc-creation/plans/:id/web-search.
func (h *Handler) RunPlanWebSearch(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	var req WebSearchPlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	run, snapshots, err := h.service.RunPlanWebSearch(c.Request.Context(), userID, planID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to run plan web search")
		return
	}
	c.JSON(http.StatusOK, WebSearchPlanResponse{
		Run:       toDocWebSearchRunResponse(run),
		Snapshots: toDocWebSnapshotResponses(snapshots),
	})
}

// DiscoverPlanProjects handles POST /doc-creation/plans/:id/discover-projects.
func (h *Handler) DiscoverPlanProjects(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	planID, ok := parseIDParam(c, "id", "Invalid plan ID")
	if !ok {
		return
	}
	var req DiscoverProjectsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	plan, candidates, err := h.service.DiscoverPlanProjects(userID, planID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to discover projects")
		return
	}
	c.JSON(http.StatusOK, DiscoverProjectsResponse{
		Plan:       toPlanResponse(plan),
		Candidates: toProjectDiscoveryCandidateResponses(candidates),
	})
}

// GetWebSnapshot handles GET /doc-creation/web-snapshots/:id.
func (h *Handler) GetWebSnapshot(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	snapshotID, ok := parseIDParam(c, "id", "Invalid snapshot ID")
	if !ok {
		return
	}
	snapshot, err := h.service.GetWebSnapshot(userID, snapshotID)
	if err != nil {
		writeServiceError(c, err, "Failed to get web snapshot")
		return
	}
	c.JSON(http.StatusOK, toDocWebSnapshotResponse(snapshot))
}
