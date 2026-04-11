package extraction

import (
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrExtractionNotFound = errors.New("extraction not found")
	ErrTemplateNotFound   = errors.New("template not found")
	ErrVersionNotFound    = errors.New("template version not found")
)

// Service handles extraction business logic.
type Service struct {
	db *gorm.DB
}

// NewService creates a new extraction service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// Create creates a new extraction record in pending status.
// The actual LLM extraction is triggered asynchronously.
func (s *Service) Create(sourceTemplateID, sourceVersionID, createdBy uuid.UUID, extractionType, modelProvider, modelName string) (*models.TemplateExtraction, error) {
	// Verify source version exists
	var version models.TemplateVersion
	if err := s.db.First(&version, "id = ? AND template_id = ?", sourceVersionID, sourceTemplateID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrVersionNotFound
		}
		return nil, err
	}

	extraction := models.TemplateExtraction{
		SourceTemplateID: sourceTemplateID,
		SourceVersionID:  sourceVersionID,
		ExtractionType:   extractionType,
		Status:           "pending",
		ModelProvider:     modelProvider,
		ModelName:         modelName,
		CreatedBy:         createdBy,
	}

	if err := s.db.Create(&extraction).Error; err != nil {
		return nil, err
	}

	return &extraction, nil
}

// Get retrieves an extraction by ID.
func (s *Service) Get(id uuid.UUID) (*models.TemplateExtraction, error) {
	var extraction models.TemplateExtraction
	if err := s.db.First(&extraction, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrExtractionNotFound
		}
		return nil, err
	}
	return &extraction, nil
}

// UpdateEdited saves user edits to the extraction.
func (s *Service) UpdateEdited(id uuid.UUID, editedContent json.RawMessage) (*models.TemplateExtraction, error) {
	extraction, err := s.Get(id)
	if err != nil {
		return nil, err
	}

	content := string(editedContent)
	extraction.EditedContent = &content
	if err := s.db.Model(extraction).Update("edited_content", content).Error; err != nil {
		return nil, err
	}

	return extraction, nil
}

// List lists extractions for a template, optionally filtered by type.
func (s *Service) List(templateID uuid.UUID, extractionType string, page, pageSize int) ([]models.TemplateExtraction, int64, error) {
	query := s.db.Model(&models.TemplateExtraction{}).Where("source_template_id = ?", templateID)
	if extractionType != "" {
		query = query.Where("extraction_type = ?", extractionType)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var extractions []models.TemplateExtraction
	offset := (page - 1) * pageSize
	if err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&extractions).Error; err != nil {
		return nil, 0, err
	}

	return extractions, total, nil
}

// MarkCompleted updates extraction status to completed with content.
func (s *Service) MarkCompleted(id uuid.UUID, extractedContent string, meta string) error {
	return s.db.Model(&models.TemplateExtraction{}).Where("id = ?", id).Updates(map[string]interface{}{
		"status":            "completed",
		"extracted_content": extractedContent,
		"extracted_meta":    meta,
	}).Error
}

// MarkFailed updates extraction status to failed.
func (s *Service) MarkFailed(id uuid.UUID, meta string) error {
	return s.db.Model(&models.TemplateExtraction{}).Where("id = ?", id).Updates(map[string]interface{}{
		"status":         "failed",
		"extracted_meta": meta,
	}).Error
}
