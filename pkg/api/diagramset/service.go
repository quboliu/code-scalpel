package diagramset

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Sentinel errors returned by the service layer.
var (
	ErrNotFound = errors.New("diagram set not found")
)

// ListFilter holds the supported list / search filters at the SQL layer.
type ListFilter struct {
	Engine     string
	Tags       []string // AND semantics: diagram must carry every listed tag
	Query      string   // matched against name / description with ILIKE
	SourceKind string   // optional: "builtin" / "user" / "ai_generated"
	Page       int
	PageSize   int
}

// Service holds DB-coupled CRUD + search logic for Diagram Sets.
//
// Vector retrieval is intentionally absent at this layer: the indexer in
// pkg/diagramsets writes embeddings out-of-band and the γ-phase Search will
// query them through a sibling method. This keeps the synchronous request
// path independent of embedding availability.
type Service struct {
	db *gorm.DB
}

// NewService returns a service bound to the given DB handle.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// List returns a page of diagram sets matching the filter.
func (s *Service) List(filter ListFilter) ([]models.DiagramSet, int64, error) {
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PageSize < 1 {
		filter.PageSize = 30
	}
	if filter.PageSize > 100 {
		filter.PageSize = 100
	}

	query := s.db.Model(&models.DiagramSet{}).Preload("Tags")
	if filter.Engine != "" {
		query = query.Where("engine = ?", filter.Engine)
	}
	if filter.SourceKind != "" {
		query = query.Where("source_kind = ?", filter.SourceKind)
	}
	if filter.Query != "" {
		pattern := "%" + filter.Query + "%"
		query = query.Where("name ILIKE ? OR description ILIKE ?", pattern, pattern)
	}
	if len(filter.Tags) > 0 {
		sub := s.db.Model(&models.DiagramTag{}).
			Select("diagram_id").
			Where("tag IN ?", filter.Tags).
			Group("diagram_id").
			Having("COUNT(DISTINCT tag) = ?", len(filter.Tags))
		query = query.Where("id IN (?)", sub)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var rows []models.DiagramSet
	offset := (filter.Page - 1) * filter.PageSize
	if err := query.Order("updated_at DESC").
		Offset(offset).Limit(filter.PageSize).
		Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// Get returns one diagram by id with its tags preloaded.
func (s *Service) Get(id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	err := s.db.Preload("Tags").Where("id = ?", id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// Create inserts a user-authored diagram and any user-namespace tags supplied
// in the request. Author is the requesting user's id rendered as string.
func (s *Service) Create(req CreateDiagramSetRequest, userID uuid.UUID) (*models.DiagramSet, error) {
	row := models.DiagramSet{
		Name:        req.Name,
		Engine:      req.Engine,
		Source:      req.Source,
		Description: req.Description,
		Thumbnail:   req.Thumbnail,
		Author:      userID.String(),
		SourceKind:  models.DiagramSourceUser,
	}
	if err := s.db.Create(&row).Error; err != nil {
		return nil, err
	}
	if err := s.replaceUserTags(row.ID, req.Tags); err != nil {
		return nil, err
	}
	return s.Get(row.ID)
}

// Update patches mutable fields. If req.Tags is non-nil the user-namespace
// tag set is replaced (auto tags are not touched).
func (s *Service) Update(id uuid.UUID, req UpdateDiagramSetRequest) (*models.DiagramSet, error) {
	row, err := s.Get(id)
	if err != nil {
		return nil, err
	}

	updates := map[string]any{}
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Source != nil {
		updates["source"] = *req.Source
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Thumbnail != nil {
		updates["thumbnail"] = *req.Thumbnail
	}
	if len(updates) > 0 {
		if err := s.db.Model(row).Updates(updates).Error; err != nil {
			return nil, err
		}
	}
	if req.Tags != nil {
		if err := s.replaceUserTags(id, *req.Tags); err != nil {
			return nil, err
		}
	}
	return s.Get(id)
}

// Delete removes a diagram and cascades to its tags / embeddings.
func (s *Service) Delete(id uuid.UUID) error {
	res := s.db.Where("id = ?", id).Delete(&models.DiagramSet{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

// Search is the P1-β SQL-only path: applies the List filter then bumps each
// hit's score by a small heuristic (engine match / name-contains-intent /
// tag overlap). P1-γ swaps the body for a two-path pgvector cosine merge
// with the existing filter still applied at SQL.
func (s *Service) Search(req SearchDiagramSetRequest) ([]SearchMatch, error) {
	topK := req.TopK
	if topK <= 0 || topK > 50 {
		topK = 6
	}

	rows, _, err := s.List(ListFilter{
		Engine:   req.Engine,
		Tags:     req.Tags,
		Query:    req.Intent,
		Page:     1,
		PageSize: topK,
	})
	if err != nil {
		return nil, err
	}

	matches := make([]SearchMatch, 0, len(rows))
	for i := range rows {
		r := rows[i]
		score := float32(0.5) // baseline for any SQL hit
		if req.Engine != "" && r.Engine == req.Engine {
			score += 0.2
		}
		if req.Intent != "" && strings.Contains(
			strings.ToLower(r.Name+" "+r.Description),
			strings.ToLower(req.Intent),
		) {
			score += 0.2
		}
		if len(req.Tags) > 0 {
			have := make(map[string]bool, len(r.Tags))
			for _, t := range r.Tags {
				have[t.Tag] = true
			}
			hits := 0
			for _, want := range req.Tags {
				if have[want] {
					hits++
				}
			}
			score += float32(hits) / float32(len(req.Tags)) * 0.1
		}
		if score > 1.0 {
			score = 1.0
		}
		matches = append(matches, SearchMatch{
			Diagram: ToDiagramResponse(&r),
			Scores:  map[string]float32{"sql": score},
			Final:   score,
		})
	}
	return matches, nil
}

// EnqueueReindex is a P1-β placeholder. P1-γ wires this to an actual
// diagramset-index job queue (likely a dedicated diagram_index_jobs table to
// avoid the project_id NOT NULL constraint on models.Job — see amendments §4).
func (s *Service) EnqueueReindex(id uuid.UUID) (string, error) {
	if _, err := s.Get(id); err != nil {
		return "", err
	}
	return "pending-implementation-in-p1-gamma", nil
}

// replaceUserTags swaps the entire user-namespace tag set for one diagram.
// Auto-namespace tags are left intact so a re-indexing pass can independently
// rewrite them. Tag weight defaults to 1.0 when not supplied.
func (s *Service) replaceUserTags(diagramID uuid.UUID, inputs []DiagramTagInput) error {
	if err := s.db.Where("diagram_id = ? AND namespace = ?", diagramID, models.DiagramTagUser).
		Delete(&models.DiagramTag{}).Error; err != nil {
		return err
	}
	for _, in := range inputs {
		weight := in.Weight
		if weight <= 0 {
			weight = 1.0
		}
		t := models.DiagramTag{
			DiagramID: diagramID,
			Namespace: models.DiagramTagUser,
			Tag:       in.Tag,
			Weight:    weight,
		}
		if err := s.db.Create(&t).Error; err != nil {
			return err
		}
	}
	return nil
}
