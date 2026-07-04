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
	EntryKind       string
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
	if kind := normalizeEntryKind(filter.EntryKind); kind != "" {
		query = query.Where("entry_kind = ?", kind)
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
		query = query.Where("LOWER(term) LIKE ? OR LOWER(category) LIKE ? OR LOWER(definition) LIKE ? OR LOWER(usage) LIKE ? OR LOWER(aliases) LIKE ?", like, like, like, like, like)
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
	return s.ListAllTermsByKind(ctx, projectID, analysisVersion, "")
}

func (s *Store) ListAllTermsByKind(ctx context.Context, projectID uuid.UUID, analysisVersion string, entryKind string) ([]models.LexiconTerm, error) {
	terms, _, err := s.ListTerms(ctx, projectID, ListFilter{
		AnalysisVersion: analysisVersion,
		EntryKind:       entryKind,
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
			EntryKind:       entryKind,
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
	return s.UpsertConceptTerms(ctx, projectID, analysisVersion, terms)
}

func (s *Store) UpsertConceptTerms(ctx context.Context, projectID uuid.UUID, analysisVersion string, terms []NormalizedTerm) (int, error) {
	return s.upsertTermsByKind(ctx, projectID, analysisVersion, models.LexiconEntryKindConcept, terms)
}

func (s *Store) UpsertSymbolTerms(ctx context.Context, projectID uuid.UUID, analysisVersion string, terms []NormalizedTerm) (int, error) {
	return s.upsertTermsByKind(ctx, projectID, analysisVersion, models.LexiconEntryKindSymbol, terms)
}

func (s *Store) upsertTermsByKind(ctx context.Context, projectID uuid.UUID, analysisVersion string, entryKind string, terms []NormalizedTerm) (int, error) {
	if s == nil || s.db == nil {
		return 0, fmt.Errorf("lexicon store database is not configured")
	}
	entryKind = normalizeEntryKind(entryKind)
	if entryKind == "" {
		entryKind = models.LexiconEntryKindConcept
	}

	now := time.Now().UTC()
	rows := make([]models.LexiconTerm, 0, len(terms))
	rowIndex := make(map[string]int, len(terms))
	for _, term := range terms {
		term.EntryKind = entryKind
		term.Evidence = normalizeTermEvidence(term.Evidence)
		if len(term.Evidence) == 0 {
			continue
		}
		category := strings.TrimSpace(term.Category)
		usage := strings.TrimSpace(term.Usage)
		if entryKind == models.LexiconEntryKindConcept {
			normalizedCategory, ok := normalizeCategory(term.Category)
			if !ok || usage == "" {
				continue
			}
			category = normalizedCategory
		} else {
			if strings.TrimSpace(term.Definition) == "" {
				continue
			}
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
		row := models.LexiconTerm{
			ID:               uuid.New(),
			ProjectID:        projectID,
			AnalysisVersion:  analysisVersion,
			EntryKind:        entryKind,
			Scope:            term.Scope,
			ScopeRef:         term.ScopeRef,
			Term:             term.Term,
			Category:         category,
			Definition:       term.Definition,
			Usage:            usage,
			Aliases:          string(aliases),
			Domain:           term.Domain,
			Evidence:         string(evidence),
			CandidateCount:   term.CandidateCount,
			FirstSeenVersion: analysisVersion,
			LastSeenVersion:  analysisVersion,
			CreatedAt:        now,
			UpdatedAt:        now,
		}
		key := lexiconTermStableKey(row.EntryKind, row.Scope, row.ScopeRef, row.Term)
		if existing, ok := rowIndex[key]; ok {
			rows[existing] = mergeLexiconTermRows(rows[existing], row, now)
			continue
		}
		rowIndex[key] = len(rows)
		rows = append(rows, row)
	}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("project_id = ? AND entry_kind = ? AND analysis_version = ?", projectID, entryKind, analysisVersion).Delete(&models.LexiconTerm{}).Error; err != nil {
			return err
		}
		if len(rows) > 0 {
			if err := tx.Clauses(clause.OnConflict{
				Columns: []clause.Column{
					{Name: "project_id"},
					{Name: "entry_kind"},
					{Name: "scope"},
					{Name: "scope_ref"},
					{Name: "term"},
				},
				DoUpdates: clause.Assignments(map[string]any{
					"analysis_version":  gorm.Expr("excluded.analysis_version"),
					"category":          gorm.Expr("excluded.category"),
					"definition":        gorm.Expr("excluded.definition"),
					"usage":             gorm.Expr("excluded.usage"),
					"aliases":           gorm.Expr("excluded.aliases"),
					"domain":            gorm.Expr("excluded.domain"),
					"evidence":          gorm.Expr("excluded.evidence"),
					"candidate_count":   gorm.Expr("excluded.candidate_count"),
					"last_seen_version": gorm.Expr("excluded.last_seen_version"),
					"updated_at":        now,
				}),
			}).CreateInBatches(rows, 200).Error; err != nil {
				return err
			}
		}
		return tx.Where("project_id = ? AND entry_kind = ? AND analysis_version <> ?", projectID, entryKind, analysisVersion).Delete(&models.LexiconTerm{}).Error
	})
	if err != nil {
		return 0, err
	}
	return len(rows), nil
}

func lexiconTermStableKey(entryKind, scope, scopeRef, term string) string {
	return strings.Join([]string{
		strings.TrimSpace(entryKind),
		strings.TrimSpace(scope),
		strings.TrimSpace(scopeRef),
		strings.TrimSpace(term),
	}, "\x00")
}

func mergeLexiconTermRows(existing, incoming models.LexiconTerm, now time.Time) models.LexiconTerm {
	existing.AnalysisVersion = incoming.AnalysisVersion
	existing.Category = firstNonBlank(incoming.Category, existing.Category)
	existing.Definition = firstNonBlank(incoming.Definition, existing.Definition)
	existing.Usage = firstNonBlank(incoming.Usage, existing.Usage)
	existing.Aliases = mergeJSONArrayStrings(existing.Aliases, incoming.Aliases)
	existing.Domain = firstNonBlank(incoming.Domain, existing.Domain)
	existing.Evidence = mergeJSONArrayStrings(existing.Evidence, incoming.Evidence)
	existing.CandidateCount += incoming.CandidateCount
	existing.LastSeenVersion = incoming.LastSeenVersion
	existing.UpdatedAt = now
	return existing
}

func firstNonBlank(preferred, fallback string) string {
	if strings.TrimSpace(preferred) != "" {
		return preferred
	}
	return fallback
}

func mergeJSONArrayStrings(left, right string) string {
	var out []any
	seen := map[string]struct{}{}
	appendRaw := func(raw string) {
		var values []any
		if err := json.Unmarshal([]byte(raw), &values); err != nil {
			return
		}
		for _, value := range values {
			encoded, err := json.Marshal(value)
			if err != nil {
				continue
			}
			key := string(encoded)
			if _, ok := seen[key]; ok {
				continue
			}
			seen[key] = struct{}{}
			out = append(out, value)
		}
	}
	appendRaw(left)
	appendRaw(right)
	if len(out) == 0 {
		return "[]"
	}
	encoded, err := json.Marshal(out)
	if err != nil {
		return left
	}
	return string(encoded)
}

func normalizeEntryKind(kind string) string {
	switch strings.TrimSpace(strings.ToLower(kind)) {
	case models.LexiconEntryKindConcept:
		return models.LexiconEntryKindConcept
	case models.LexiconEntryKindSymbol:
		return models.LexiconEntryKindSymbol
	default:
		return ""
	}
}
