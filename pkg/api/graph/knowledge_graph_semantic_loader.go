package graph

import (
	"context"
	"errors"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const maxCardsUaLexiconTerms = 120

func (s *Service) loadCardsUaSemanticAssets(ctx context.Context, projectID uuid.UUID, version string, base *CardsUaKnowledgeGraphResponse) CardsUaSemanticAssets {
	terms, err := s.loadCardsUaLexiconTerms(ctx, projectID, maxCardsUaLexiconTerms)
	if err != nil {
		slog.Warn("failed to load Cards UA lexicon assets", "project_id", projectID, "error", err)
	}

	var insights *GraphInsightsResponse
	if strings.TrimSpace(version) != "" && version != "none" {
		if snapshot, ok, err := s.loadInsightSnapshot(ctx, projectID, version); err != nil {
			slog.Warn("failed to load Cards UA insight assets", "project_id", projectID, "version", version, "error", err)
		} else if ok {
			insights = &snapshot
		}
	}

	documents, err := s.loadCardsUaSpaceDocuments(ctx, projectID, version, maxCardsUaSpaceDocuments)
	if err != nil {
		slog.Warn("failed to load Cards UA space document assets", "project_id", projectID, "version", version, "error", err)
	}

	if len(terms) == 0 && insights == nil && len(documents) == 0 {
		return CardsUaSemanticAssets{}
	}
	return BuildCardsUaSemanticAssets(terms, insights, documents, base)
}

func (s *Service) loadCardsUaLexiconTerms(ctx context.Context, projectID uuid.UUID, limit int) ([]models.LexiconTerm, error) {
	if limit <= 0 {
		return nil, nil
	}
	if lexiconVersion, ok, err := s.latestSucceededLexiconVersion(ctx, projectID); err != nil {
		return nil, err
	} else if ok {
		terms, err := s.repo.FindLexiconTermsByVersion(ctx, projectID, lexiconVersion, limit)
		if err != nil {
			return nil, err
		}
		if len(terms) > 0 {
			return terms, nil
		}
	}

	return s.repo.FindLatestLexiconTerms(ctx, projectID, limit)
}

func (s *Service) latestSucceededLexiconVersion(ctx context.Context, projectID uuid.UUID) (string, bool, error) {
	run, err := s.repo.FindLatestSucceededArtifactRunByTrack(ctx, projectID, models.ArtifactTrackLexicon)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	if strings.TrimSpace(run.AnalysisVersion) == "" {
		return "", false, nil
	}
	return run.AnalysisVersion, true, nil
}
