package doccreation

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func (h *Handler) ListPresets(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	presets, total, err := h.service.ListPresets(userID)
	if err != nil {
		writeServiceError(c, err, "Failed to list doc creation presets")
		return
	}
	responses := make([]DocCreationPresetResponse, len(presets))
	for i := range presets {
		responses[i] = toPresetResponse(&presets[i])
	}
	c.JSON(http.StatusOK, ListPresetsResponse{Presets: responses, Total: total})
}

func (h *Handler) CreatePreset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req CreatePresetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	preset, err := h.service.CreatePreset(userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create doc creation preset")
		return
	}
	c.JSON(http.StatusCreated, toPresetResponse(preset))
}

func (h *Handler) UsePreset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	presetID, ok := parseIDParam(c, "id", "Invalid preset ID")
	if !ok {
		return
	}
	var req UsePresetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	preset, plan, err := h.service.UsePreset(userID, presetID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to use doc creation preset")
		return
	}
	c.JSON(http.StatusCreated, UsePresetResponse{Preset: toPresetResponse(preset), Plan: toPlanResponse(plan)})
}

func (h *Handler) DeletePreset(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	presetID, ok := parseIDParam(c, "id", "Invalid preset ID")
	if !ok {
		return
	}
	if err := h.service.DeletePreset(userID, presetID); err != nil {
		writeServiceError(c, err, "Failed to delete doc creation preset")
		return
	}
	c.Status(http.StatusNoContent)
}
