package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) RunPlanWebSearch(ctx context.Context, userID, planID uuid.UUID, req WebSearchPlanRequest) (*models.DocWebSearchRun, []models.DocWebSnapshot, error) {
	maxResults := normalizeWebMaxResults(req.MaxResults)
	snapshotEnabled := req.Snapshot == nil || *req.Snapshot
	var plan *models.DocCreationPlan
	var run models.DocWebSearchRun
	var redactedQuery string
	var dlpRun *models.DLPScanRun

	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		foundPlan, err := s.findOwnedPlanWithRepo(tx, userID, planID)
		if err != nil {
			return err
		}
		if foundPlan.WebPolicy == models.DocCreationWebPolicyOff {
			return ErrInvalidRequest
		}
		plan = foundPlan
		query := strings.TrimSpace(req.Query)
		if query == "" {
			query = strings.TrimSpace(plan.Goal)
		}
		if query == "" {
			return ErrInvalidRequest
		}
		dlpRun, _, redactedQuery, err = s.runAndPersistDLP(ctx, tx, userID, plan.TargetDocumentID, nil, nil, &plan.ID, models.DLPScanScopeWebSearchQuery, models.DLPScanModeRedact, query, map[string]any{
			"source": "web_search_query",
		})
		if err != nil {
			return err
		}
		provider := "direct_url"
		if len(req.URLs) == 0 {
			if s.webSearchAdapter == nil {
				return ErrInvalidRequest
			}
			provider = s.webSearchAdapter.ProviderName()
		}
		run = models.DocWebSearchRun{
			ID:            uuid.New(),
			UserID:        userID,
			PlanID:        plan.ID,
			DLPScanRunID:  &dlpRun.ID,
			Provider:      provider,
			Query:         redactedQuery,
			RedactedQuery: redactedQuery,
			Status:        models.DocWebSearchStatusRunning,
			MetadataJSON: marshalTraceJSON(map[string]any{
				"snapshot":    snapshotEnabled,
				"max_results": maxResults,
			}),
		}
		return tx.CreateWebSearchRun(context.Background(), &run)
	})
	if err != nil {
		return nil, nil, err
	}

	results, searchErr := s.webSearchResults(ctx, redactedQuery, req.URLs, maxResults)
	if searchErr != nil {
		_ = s.repo.UpdateWebSearchRunFields(context.Background(), run.ID, map[string]any{
			"status":        models.DocWebSearchStatusFailed,
			"error_message": searchErr.Error(),
		})
		run.Status = models.DocWebSearchStatusFailed
		run.ErrorMessage = searchErr.Error()
		return &run, nil, searchErr
	}

	snapshots := make([]models.DocWebSnapshot, 0, len(results))
	for _, result := range results {
		snapshot := models.DocWebSnapshot{
			ID:           uuid.New(),
			UserID:       userID,
			PlanID:       planID,
			SearchRunID:  &run.ID,
			URL:          result.URL,
			Title:        result.Title,
			Snippet:      result.Snippet,
			Status:       models.DocWebSnapshotStatusFetched,
			MetadataJSON: "{}",
		}
		if snapshotEnabled {
			fetched, err := s.webSnapshotFetcher.Fetch(ctx, result.URL)
			if err != nil {
				snapshot.Status = models.DocWebSnapshotStatusFailed
				snapshot.ErrorMessage = err.Error()
			} else {
				snapshot.FinalURL = fetched.FinalURL
				if strings.TrimSpace(fetched.Title) != "" {
					snapshot.Title = fetched.Title
				}
				snapshot.HTTPStatus = fetched.HTTPStatus
				snapshot.ContentType = fetched.ContentType
				snapshot.ContentSHA256 = fetched.ContentSHA256
				snapshot.Excerpt = fetched.Excerpt
				snapshot.SnapshotText = fetched.Text
				snapshot.FetchedAt = &fetched.FetchedAt
			}
		}
		snapshots = append(snapshots, snapshot)
	}

	err = s.repo.WithinTx(context.Background(), func(tx Repository) error {
		for i := range snapshots {
			if err := tx.CreateWebSnapshot(context.Background(), &snapshots[i]); err != nil {
				return err
			}
		}
		if err := appendWebSearchRunToPlanJSON(tx, plan, run.ID, snapshots); err != nil {
			return err
		}
		if err := tx.UpdateWebSearchRunFields(context.Background(), run.ID, map[string]any{
			"status":          models.DocWebSearchStatusCompleted,
			"results_count":   len(results),
			"snapshots_count": len(snapshots),
		}); err != nil {
			return err
		}
		run.Status = models.DocWebSearchStatusCompleted
		run.ResultsCount = len(results)
		run.SnapshotsCount = len(snapshots)
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return &run, snapshots, nil
}

func (s *Service) GetWebSnapshot(userID, snapshotID uuid.UUID) (*models.DocWebSnapshot, error) {
	snapshot, err := s.repo.FindWebSnapshotForUser(context.Background(), snapshotID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrWebSnapshotNotFound
		}
		return nil, err
	}
	return snapshot, nil
}

func (s *Service) webSearchResults(ctx context.Context, query string, urls []string, maxResults int) ([]WebSearchResult, error) {
	if len(urls) > 0 {
		results := make([]WebSearchResult, 0, minInt(len(urls), maxResults))
		for _, rawURL := range urls {
			if len(results) >= maxResults {
				break
			}
			rawURL = strings.TrimSpace(rawURL)
			if rawURL == "" {
				continue
			}
			results = append(results, WebSearchResult{URL: rawURL, Title: rawURL})
		}
		return results, nil
	}
	if s.webSearchAdapter == nil {
		return nil, ErrInvalidRequest
	}
	return s.webSearchAdapter.Search(ctx, WebSearchRequest{Query: query, MaxResults: maxResults})
}

func appendWebSearchRunToPlanJSON(tx Repository, plan *models.DocCreationPlan, runID uuid.UUID, snapshots []models.DocWebSnapshot) error {
	payload := map[string]any{}
	if strings.TrimSpace(plan.PlanJSON) != "" {
		if err := json.Unmarshal([]byte(plan.PlanJSON), &payload); err != nil {
			return ErrInvalidRequest
		}
	}
	existing, _ := payload["web_search_runs"].([]any)
	snapshotIDs := make([]string, len(snapshots))
	for i := range snapshots {
		snapshotIDs[i] = snapshots[i].ID.String()
	}
	existing = append(existing, map[string]any{
		"run_id":       runID.String(),
		"snapshot_ids": snapshotIDs,
		"created_at":   time.Now().UTC().Format(time.RFC3339),
	})
	payload["web_search_runs"] = existing
	out := marshalTraceJSON(payload)
	plan.PlanJSON = out
	return tx.UpdatePlanFields(context.Background(), plan.ID, map[string]any{"plan_json": out})
}
