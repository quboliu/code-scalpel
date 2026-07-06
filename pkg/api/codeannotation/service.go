package codeannotation

import (
	"context"
	"errors"
	"path"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
)

var (
	ErrProjectNotFound     = errors.New("project not found")
	ErrNotAuthorized       = errors.New("not authorized to access this project")
	ErrAnnotationNotFound  = errors.New("code annotation not found")
	ErrInvalidAnchor       = errors.New("invalid code annotation anchor")
	ErrInvalidBody         = errors.New("invalid code annotation body")
	ErrInvalidStatus       = errors.New("invalid code annotation status")
	ErrInvalidSelectedHash = errors.New("invalid selected text hash")
)

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

func (s *Service) List(ctx context.Context, projectID, userID uuid.UUID, filePath string) ([]models.CodeAnnotation, error) {
	if _, err := s.loadOwnedProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	query := s.db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("file_path ASC, start_line ASC, created_at ASC")
	if strings.TrimSpace(filePath) != "" {
		clean, err := cleanCodePath(filePath)
		if err != nil {
			return nil, err
		}
		query = query.Where("file_path = ?", clean)
	}

	var items []models.CodeAnnotation
	if err := query.Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (s *Service) Create(ctx context.Context, projectID, userID uuid.UUID, req CreateRequest) (*models.CodeAnnotation, error) {
	if _, err := s.loadOwnedProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	anchor, err := normalizeAnchor(req.FilePath, req.StartLine, req.EndLine)
	if err != nil {
		return nil, err
	}
	body, err := cleanBody(req.BodyMarkdown)
	if err != nil {
		return nil, err
	}
	hash, err := cleanSelectedHash(req.SelectedTextHash)
	if err != nil {
		return nil, err
	}

	annotation := models.CodeAnnotation{
		ProjectID:        projectID,
		FilePath:         anchor.FilePath,
		StartLine:        anchor.StartLine,
		EndLine:          anchor.EndLine,
		SelectedTextHash: hash,
		BodyMarkdown:     body,
		Status:           models.CodeAnnotationStatusOpen,
		CreatedBy:        userID,
		UpdatedBy:        userID,
	}
	if err := s.db.WithContext(ctx).Create(&annotation).Error; err != nil {
		return nil, err
	}
	return &annotation, nil
}

func (s *Service) Update(ctx context.Context, projectID, userID, annotationID uuid.UUID, req UpdateRequest) (*models.CodeAnnotation, error) {
	if _, err := s.loadOwnedProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	var annotation models.CodeAnnotation
	if err := s.db.WithContext(ctx).
		Where("id = ? AND project_id = ?", annotationID, projectID).
		First(&annotation).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrAnnotationNotFound
		}
		return nil, err
	}

	nextPath := annotation.FilePath
	nextStart := annotation.StartLine
	nextEnd := annotation.EndLine
	if req.FilePath != nil {
		nextPath = *req.FilePath
	}
	if req.StartLine != nil {
		nextStart = *req.StartLine
	}
	if req.EndLine != nil {
		nextEnd = *req.EndLine
	}
	if req.FilePath != nil || req.StartLine != nil || req.EndLine != nil {
		anchor, err := normalizeAnchor(nextPath, nextStart, nextEnd)
		if err != nil {
			return nil, err
		}
		annotation.FilePath = anchor.FilePath
		annotation.StartLine = anchor.StartLine
		annotation.EndLine = anchor.EndLine
	}
	if req.SelectedTextHash != nil {
		hash, err := cleanSelectedHash(*req.SelectedTextHash)
		if err != nil {
			return nil, err
		}
		annotation.SelectedTextHash = hash
	}
	if req.BodyMarkdown != nil {
		body, err := cleanBody(*req.BodyMarkdown)
		if err != nil {
			return nil, err
		}
		annotation.BodyMarkdown = body
	}
	if req.Status != nil {
		status, err := cleanStatus(*req.Status)
		if err != nil {
			return nil, err
		}
		annotation.Status = status
	}
	annotation.UpdatedBy = userID

	if err := s.db.WithContext(ctx).Save(&annotation).Error; err != nil {
		return nil, err
	}
	return &annotation, nil
}

func (s *Service) Delete(ctx context.Context, projectID, userID, annotationID uuid.UUID) error {
	if _, err := s.loadOwnedProject(ctx, projectID, userID); err != nil {
		return err
	}
	res := s.db.WithContext(ctx).
		Where("id = ? AND project_id = ?", annotationID, projectID).
		Delete(&models.CodeAnnotation{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrAnnotationNotFound
	}
	return nil
}

func (s *Service) loadOwnedProject(ctx context.Context, projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrNotAuthorized
	}
	return &project, nil
}

type normalizedAnchor struct {
	FilePath  string
	StartLine int
	EndLine   int
}

func normalizeAnchor(filePath string, startLine, endLine int) (normalizedAnchor, error) {
	cleanPath, err := cleanCodePath(filePath)
	if err != nil {
		return normalizedAnchor{}, err
	}
	if startLine < 1 || endLine < 1 || endLine < startLine {
		return normalizedAnchor{}, ErrInvalidAnchor
	}
	return normalizedAnchor{FilePath: cleanPath, StartLine: startLine, EndLine: endLine}, nil
}

func cleanCodePath(raw string) (string, error) {
	p := strings.TrimSpace(raw)
	if p == "" || strings.HasPrefix(p, "/") || strings.Contains(p, "\\") {
		return "", ErrInvalidAnchor
	}
	if !utf8.ValidString(p) {
		return "", ErrInvalidAnchor
	}
	for _, r := range p {
		if unicode.IsControl(r) {
			return "", ErrInvalidAnchor
		}
	}
	cleaned := path.Clean(p)
	if cleaned == "." || cleaned == ".." || strings.HasPrefix(cleaned, "../") {
		return "", ErrInvalidAnchor
	}
	return cleaned, nil
}

func cleanBody(raw string) (string, error) {
	body := strings.TrimSpace(raw)
	if body == "" {
		return "", ErrInvalidBody
	}
	if !utf8.ValidString(body) {
		return "", ErrInvalidBody
	}
	return body, nil
}

func cleanSelectedHash(raw string) (string, error) {
	hash := strings.TrimSpace(raw)
	if hash == "" {
		return "", nil
	}
	if len(hash) > 128 || !utf8.ValidString(hash) {
		return "", ErrInvalidSelectedHash
	}
	for _, r := range hash {
		if unicode.IsSpace(r) || unicode.IsControl(r) {
			return "", ErrInvalidSelectedHash
		}
	}
	return hash, nil
}

func cleanStatus(raw string) (string, error) {
	status := strings.TrimSpace(raw)
	switch status {
	case models.CodeAnnotationStatusOpen, models.CodeAnnotationStatusResolved:
		return status, nil
	default:
		return "", ErrInvalidStatus
	}
}
