package lexicon

import (
	"context"
	"encoding/json"
	"fmt"
	"path"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type Store struct {
	db *gorm.DB
}

func NewStore(db *gorm.DB) *Store {
	return &Store{db: db}
}

type ListFilter struct {
	AnalysisVersion string
	Scope           string
	ScopeRef        string
	Domain          string
	Query           string
	Page            int
	PageSize        int
}

func (s *Store) ListTerms(ctx context.Context, projectID uuid.UUID, filter ListFilter) ([]models.LexiconTerm, int64, error) {
	if s == nil || s.db == nil {
		return nil, 0, fmt.Errorf("lexicon store database is not configured")
	}
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PageSize < 1 {
		filter.PageSize = 50
	}
	if filter.PageSize > 200 {
		filter.PageSize = 200
	}

	query := s.db.WithContext(ctx).Model(&models.LexiconTerm{}).Where("project_id = ?", projectID)
	if strings.TrimSpace(filter.AnalysisVersion) != "" {
		query = query.Where("analysis_version = ?", strings.TrimSpace(filter.AnalysisVersion))
	}
	if strings.TrimSpace(filter.Scope) != "" {
		query = query.Where("scope = ?", strings.TrimSpace(filter.Scope))
	}
	if strings.TrimSpace(filter.ScopeRef) != "" {
		query = query.Where("scope_ref = ?", strings.TrimSpace(filter.ScopeRef))
	}
	if strings.TrimSpace(filter.Domain) != "" {
		query = query.Where("domain = ?", strings.TrimSpace(filter.Domain))
	}
	if q := strings.TrimSpace(filter.Query); q != "" {
		like := "%" + strings.ToLower(q) + "%"
		query = query.Where("LOWER(term) LIKE ? OR LOWER(definition) LIKE ? OR LOWER(aliases) LIKE ?", like, like, like)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var terms []models.LexiconTerm
	err := query.Order("scope ASC, scope_ref ASC, term ASC").
		Offset((filter.Page - 1) * filter.PageSize).
		Limit(filter.PageSize).
		Find(&terms).Error
	return terms, total, err
}

func (s *Store) ListAllTerms(ctx context.Context, projectID uuid.UUID, analysisVersion string) ([]models.LexiconTerm, error) {
	terms, _, err := s.ListTerms(ctx, projectID, ListFilter{
		AnalysisVersion: analysisVersion,
		Page:            1,
		PageSize:        200,
	})
	if err != nil {
		return nil, err
	}
	if len(terms) < 200 {
		return terms, nil
	}
	all := append([]models.LexiconTerm(nil), terms...)
	for page := 2; ; page++ {
		next, _, err := s.ListTerms(ctx, projectID, ListFilter{
			AnalysisVersion: analysisVersion,
			Page:            page,
			PageSize:        200,
		})
		if err != nil {
			return nil, err
		}
		if len(next) == 0 {
			break
		}
		all = append(all, next...)
	}
	return all, nil
}

func (s *Store) UpsertTerms(ctx context.Context, projectID uuid.UUID, analysisVersion string, terms []NormalizedTerm) (int, error) {
	if s == nil || s.db == nil {
		return 0, fmt.Errorf("lexicon store database is not configured")
	}
	if len(terms) == 0 {
		return 0, nil
	}

	now := time.Now().UTC()
	rows := make([]models.LexiconTerm, 0, len(terms))
	for _, term := range terms {
		term.Evidence = normalizeTermEvidence(term.Evidence)
		if len(term.Evidence) == 0 {
			continue
		}
		term.ScopeRef = normalizeScopeRef(term.ScopeRef)
		if term.Scope == models.LexiconScopeModule {
			if file := firstProjectEvidenceFile(term.Evidence); file != "" {
				dir := path.Dir(file)
				if dir == "." || dir == "/" {
					dir = "project"
				}
				term.ScopeRef = dir
			}
		}
		aliases, err := json.Marshal(term.Aliases)
		if err != nil {
			return 0, err
		}
		evidence, err := json.Marshal(term.Evidence)
		if err != nil {
			return 0, err
		}
		rows = append(rows, models.LexiconTerm{
			ID:               uuid.New(),
			ProjectID:        projectID,
			AnalysisVersion:  analysisVersion,
			Scope:            term.Scope,
			ScopeRef:         term.ScopeRef,
			Term:             term.Term,
			Definition:       term.Definition,
			Aliases:          string(aliases),
			Domain:           term.Domain,
			Evidence:         string(evidence),
			CandidateCount:   term.CandidateCount,
			FirstSeenVersion: analysisVersion,
			LastSeenVersion:  analysisVersion,
			CreatedAt:        now,
			UpdatedAt:        now,
		})
	}
	if len(rows) == 0 {
		return 0, nil
	}

	err := s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "project_id"},
			{Name: "scope"},
			{Name: "scope_ref"},
			{Name: "term"},
		},
		DoUpdates: clause.Assignments(map[string]any{
			"analysis_version":  gorm.Expr("excluded.analysis_version"),
			"definition":        gorm.Expr("excluded.definition"),
			"aliases":           gorm.Expr("excluded.aliases"),
			"domain":            gorm.Expr("excluded.domain"),
			"evidence":          gorm.Expr("excluded.evidence"),
			"candidate_count":   gorm.Expr("excluded.candidate_count"),
			"last_seen_version": gorm.Expr("excluded.last_seen_version"),
			"updated_at":        now,
		}),
	}).CreateInBatches(rows, 200).Error
	if err != nil {
		return 0, err
	}
	return len(rows), nil
}
