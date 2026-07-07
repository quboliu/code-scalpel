package doccreation

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func (s *Service) ListParadigms(userID uuid.UUID) ([]ParadigmListItemResponse, int64, error) {
	total, err := s.repo.CountVisibleTemplates(context.Background(), userID)
	if err != nil {
		return nil, 0, err
	}
	templates, err := s.repo.ListVisibleTemplates(context.Background(), userID)
	if err != nil {
		return nil, 0, err
	}

	responses := make([]ParadigmListItemResponse, 0, len(templates))
	for i := range templates {
		response, err := s.toParadigmListItem(userID, &templates[i])
		if err != nil {
			return nil, 0, err
		}
		responses = append(responses, response)
	}
	return responses, total, nil
}

func (s *Service) GetParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findVisibleParadigmTemplate(userID, templateID)
	if err != nil {
		return nil, err
	}
	versions, err := s.visibleParadigmTemplateVersions(userID, template)
	if err != nil {
		return nil, err
	}
	versionResponses := make([]ParadigmVersionResponse, 0, len(versions))
	for i := range versions {
		response, err := toParadigmVersionResponse(&versions[i])
		if err != nil {
			return nil, err
		}
		versionResponses = append(versionResponses, response)
	}
	return &ParadigmDetailResponse{
		Template: toDocumentTemplateResponse(template),
		Versions: versionResponses,
	}, nil
}

func (s *Service) ListBoundParadigmDocuments(userID, templateID uuid.UUID) ([]BoundParadigmDocumentResponse, int64, error) {
	template, err := s.findVisibleParadigmTemplate(userID, templateID)
	if err != nil {
		return nil, 0, err
	}

	versions, err := s.repo.ListTemplateVersionsByTemplate(context.Background(), template.ID)
	if err != nil {
		return nil, 0, err
	}
	if len(versions) == 0 {
		return []BoundParadigmDocumentResponse{}, 0, nil
	}
	versionIDs := make([]uuid.UUID, 0, len(versions))
	for i := range versions {
		versionIDs = append(versionIDs, versions[i].ID)
	}

	total, err := s.repo.CountDocumentsBoundToVersions(context.Background(), versionIDs, userID)
	if err != nil {
		return nil, 0, err
	}

	rows, err := s.repo.ListDocumentsBoundToVersions(context.Background(), versionIDs, userID)
	if err != nil {
		return nil, 0, err
	}

	responses := make([]BoundParadigmDocumentResponse, 0, len(rows))
	for _, row := range rows {
		isOutdated := true
		if template.DefaultVersionID != nil {
			isOutdated = row.BoundTemplateVersionID != *template.DefaultVersionID
		}
		responses = append(responses, BoundParadigmDocumentResponse{
			ID:                     row.ID.String(),
			Title:                  row.Title,
			BoundTemplateVersionID: row.BoundTemplateVersionID.String(),
			VersionNo:              row.VersionNo,
			IsOutdated:             isOutdated,
		})
	}
	return responses, total, nil
}

func (s *Service) CreateParadigm(userID uuid.UUID, req CreateParadigmRequest) (*ParadigmDetailResponse, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, ErrInvalidRequest
	}
	paradigmJSON, err := prepareParadigmForWrite(req.Paradigm)
	if err != nil {
		return nil, err
	}
	schemaVersion, err := normalizeParadigmSchemaVersion(req.SchemaVersion)
	if err != nil {
		return nil, err
	}

	var templateID uuid.UUID
	err = s.repo.WithinTx(context.Background(), func(tx Repository) error {
		slug, err := s.uniqueTemplateSlugWithRepo(tx, firstNonEmpty(req.Slug, name))
		if err != nil {
			return err
		}
		template := models.DocumentTemplate{
			ID:          uuid.New(),
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Description),
			Category:    "workbench-doc",
			Tags:        normalizeTags([]string{"workbench-doc", "manual-paradigm"}),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.CreateTemplate(context.Background(), &template); err != nil {
			return err
		}
		version := models.DocumentTemplateVersion{
			ID:              uuid.New(),
			TemplateID:      template.ID,
			VersionNo:       1,
			BodyMarkdown:    req.BodyMarkdown,
			SchemaVersion:   schemaVersion,
			ParadigmJSON:    paradigmJSON,
			VariablesSchema: "{}",
			DiagramSlots:    "[]",
			SampleContext:   "{}",
			Status:          models.DocumentTemplateStatusActive,
			CreatedBy:       &userID,
		}
		if err := tx.CreateTemplateVersion(context.Background(), &version); err != nil {
			return err
		}
		if err := tx.UpdateTemplateFields(context.Background(), template.ID, map[string]any{"default_version_id": version.ID}); err != nil {
			return err
		}
		templateID = template.ID
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) CreateParadigmVersion(userID, templateID uuid.UUID, req CreateParadigmVersionRequest) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplateWithRepo(s.repo, userID, templateID)
	if err != nil {
		return nil, err
	}
	paradigmJSON, err := prepareParadigmForWrite(req.Paradigm)
	if err != nil {
		return nil, err
	}
	schemaVersion, err := normalizeParadigmSchemaVersion(req.SchemaVersion)
	if err != nil {
		return nil, err
	}

	err = s.repo.WithinTx(context.Background(), func(tx Repository) error {
		maxVersion, err := tx.MaxTemplateVersionNo(context.Background(), template.ID)
		if err != nil {
			return err
		}
		version := models.DocumentTemplateVersion{
			ID:              uuid.New(),
			TemplateID:      template.ID,
			VersionNo:       maxVersion + 1,
			BodyMarkdown:    req.BodyMarkdown,
			SchemaVersion:   schemaVersion,
			ParadigmJSON:    paradigmJSON,
			VariablesSchema: "{}",
			DiagramSlots:    "[]",
			SampleContext:   "{}",
			Status:          models.DocumentTemplateStatusActive,
			CreatedBy:       &userID,
		}
		if err := tx.CreateTemplateVersion(context.Background(), &version); err != nil {
			return err
		}
		if req.SetDefault {
			return tx.UpdateTemplateFields(context.Background(), template.ID, map[string]any{"default_version_id": version.ID})
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) SetParadigmDefaultVersion(userID, templateID, versionID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplateWithRepo(s.repo, userID, templateID)
	if err != nil {
		return nil, err
	}
	count, err := s.repo.CountActiveTemplateVersion(context.Background(), versionID, template.ID)
	if err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrDocumentTemplateNotFound
	}
	if err := s.repo.UpdateTemplateFields(context.Background(), template.ID, map[string]any{"default_version_id": versionID}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) ArchiveParadigm(userID, templateID uuid.UUID) error {
	template, err := s.findMutableTemplateWithRepo(s.repo, userID, templateID)
	if err != nil {
		return err
	}
	return s.repo.UpdateTemplateFields(context.Background(), template.ID, map[string]any{"status": models.DocumentTemplateStatusArchived})
}

func prepareParadigmForWrite(raw json.RawMessage) (string, error) {
	if !hasParadigm(raw) {
		return "{}", nil
	}
	doc, err := paradigm.Normalize(paradigm.SchemaVersionParadigmDoc, string(raw), "")
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrInvalidRequest, err)
	}
	if err := paradigm.Validate(doc); err != nil {
		return "", fmt.Errorf("%w: %v", ErrInvalidRequest, err)
	}
	normalized, err := json.Marshal(doc)
	if err != nil {
		return "", err
	}
	return string(normalized), nil
}

func normalizeParadigmSchemaVersion(schemaVersion int) (int, error) {
	if schemaVersion == 0 {
		return paradigm.SchemaVersionParadigmDoc, nil
	}
	if schemaVersion != paradigm.SchemaVersionParadigmDoc {
		return 0, ErrInvalidRequest
	}
	return schemaVersion, nil
}

func hasParadigm(raw json.RawMessage) bool {
	trimmed := strings.TrimSpace(string(raw))
	return trimmed != "" && trimmed != "null"
}
