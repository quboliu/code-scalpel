package doccreation

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

func currentUserID(c *gin.Context) (uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, false
	}
	return userID, true
}

func parseIDParam(c *gin.Context, name, message string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: message})
		return uuid.Nil, false
	}
	return id, true
}

func writeServiceError(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidRequest), errors.Is(err, paradigmreference.ErrInvalidReference):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
	case errors.Is(err, ErrForbidden):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Forbidden"})
	case errors.Is(err, ErrDocumentNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
	case errors.Is(err, ErrPlanNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Plan not found"})
	case errors.Is(err, ErrPresetNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Preset not found"})
	case errors.Is(err, ErrProposalNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Proposal not found"})
	case errors.Is(err, ErrTemplateNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document template version not found"})
	case errors.Is(err, ErrDocumentTemplateNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document template not found"})
	case errors.Is(err, ErrDocumentTemplatePublishMissing):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Document template has no version to publish", Details: err.Error()})
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Source project not found"})
	case errors.Is(err, ErrDiagramSetNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found"})
	case errors.Is(err, paradigmreference.ErrReferenceNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Paradigm reference not found"})
	case errors.Is(err, ErrRevisionNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Revision not found"})
	case errors.Is(err, ErrPlanChangedDuringGeneration):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Plan changed during generation; retry with the latest plan"})
	case errors.Is(err, ErrProposalConflict):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Proposal conflicts with the current document revision"})
	case errors.Is(err, ErrProposalFinalized):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Proposal has already been finalized"})
	case errors.Is(err, ErrSpacePublishConflict):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Space target already exists"})
	case errors.Is(err, ErrSpacePublishUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Space publisher is unavailable"})
	case errors.Is(err, ErrDiagramAssetUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Diagram asset publisher is unavailable"})
	case errors.Is(err, ErrDiagramBlockNotFound):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Diagram block not found"})
	case errors.Is(err, ErrWebSnapshotNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Web snapshot not found"})
	case errors.Is(err, ErrParadigmDistillLLMUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Paradigm distiller LLM is unavailable", Details: err.Error()})
	case errors.Is(err, ErrParadigmDistillLLMFailed):
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "Paradigm distiller LLM failed", Details: err.Error()})
	case errors.Is(err, ErrParadigmDistillInvalidOutput):
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "Paradigm distiller returned invalid output", Details: err.Error()})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback, Details: err.Error()})
	}
}
