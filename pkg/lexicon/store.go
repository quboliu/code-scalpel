package lexicon

import (
	"context"
	"encoding/json"
	"fmt"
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
