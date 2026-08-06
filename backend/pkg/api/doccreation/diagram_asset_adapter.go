package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	diagramsetapi "github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
)

type diagramSetAssetPublisher struct {
	inner *diagramsetapi.Service
}

// NewDiagramSetAssetPublisher adapts DiagramSet writes for Workbench Doc.
func NewDiagramSetAssetPublisher(inner *diagramsetapi.Service) DiagramAssetPublisher {
	if inner == nil {
		return nil
	}
	return diagramSetAssetPublisher{inner: inner}
}

func (p diagramSetAssetPublisher) CreateAIGeneratedDiagram(req CreateDiagramAssetRequest, userID uuid.UUID) (*models.DiagramSet, error) {
	return p.inner.CreateAIGenerated(diagramsetapi.CreateDiagramSetRequest{
		Name:        req.Name,
		Engine:      req.Engine,
		Source:      req.Source,
		Description: req.Description,
		Tags:        toDiagramSetTags(req.Tags),
	}, userID)
}

func (p diagramSetAssetPublisher) CreateDiagramVersion(userID, diagramSetID uuid.UUID, req CreateDiagramAssetVersionRequest) (*models.DiagramSetVersion, error) {
	return p.inner.CreateVersion(userID, diagramSetID, diagramsetapi.CreateDiagramSetVersionRequest{
		Title:        req.Title,
		TemplateBody: req.TemplateBody,
		ContentJSON:  req.ContentJSON,
		IsDefault:    req.IsDefault,
	})
}

func toDiagramSetTags(tags []DiagramAssetTagInput) []diagramsetapi.DiagramTagInput {
	if len(tags) == 0 {
		return nil
	}
	out := make([]diagramsetapi.DiagramTagInput, 0, len(tags))
	for _, tag := range tags {
		out = append(out, diagramsetapi.DiagramTagInput{
			Tag:    tag.Tag,
			Weight: tag.Weight,
		})
	}
	return out
}
