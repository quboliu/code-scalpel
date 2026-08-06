package doccreation

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeWebSearchAdapter struct {
	query string
	items []WebSearchResult
	err   error
}

func (f *fakeWebSearchAdapter) ProviderName() string { return "fake_search" }

func (f *fakeWebSearchAdapter) Search(_ context.Context, req WebSearchRequest) ([]WebSearchResult, error) {
	f.query = req.Query
	if f.err != nil {
		return nil, f.err
	}
	return f.items, nil
}

type fakeWebSnapshotFetcher struct {
	items map[string]FetchedWebSnapshot
}

func (f *fakeWebSnapshotFetcher) Fetch(_ context.Context, rawURL string) (FetchedWebSnapshot, error) {
	if item, ok := f.items[rawURL]; ok {
		return item, nil
	}
	return FetchedWebSnapshot{
		FinalURL:      rawURL,
		Title:         "Fetched",
		HTTPStatus:    200,
		ContentType:   "text/html",
		ContentSHA256: "hash",
		Text:          "snapshot text",
		Excerpt:       "snapshot text",
	}, nil
}

func TestRunPlanWebSearchRedactsQueryAndPersistsSnapshots(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	planID := uuid.New()
	adapter := &fakeWebSearchAdapter{
		items: []WebSearchResult{{
			Title:   "External reference",
			URL:     "https://example.com/reference",
			Snippet: "Reference snippet",
		}},
	}
	fetcher := &fakeWebSnapshotFetcher{items: map[string]FetchedWebSnapshot{
		"https://example.com/reference": {
			FinalURL:      "https://example.com/reference",
			Title:         "Reference Title",
			HTTPStatus:    200,
			ContentType:   "text/html",
			ContentSHA256: "abc123",
			Text:          "Reference Title Body",
			Excerpt:       "Reference Title Body",
		},
	}}
	svc := NewService(NewGormRepository(db)).WithWebSearchAdapter(adapter).WithWebSnapshotFetcher(fetcher)
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "查询 api_key = sk-live-secret 的公开资料",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyAsk,
		OperationIntent:  "create",
		PlanJSON:         "{}",
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}

	run, snapshots, err := svc.RunPlanWebSearch(context.Background(), userID, planID, WebSearchPlanRequest{MaxResults: 3})
	if err != nil {
		t.Fatalf("RunPlanWebSearch: %v", err)
	}
	if strings.Contains(adapter.query, "sk-live-secret") || strings.Contains(run.Query, "sk-live-secret") {
		t.Fatalf("web search query leaked raw secret: adapter=%q run=%q", adapter.query, run.Query)
	}
	if run.Status != models.DocWebSearchStatusCompleted || run.DLPScanRunID == nil {
		t.Fatalf("unexpected run: %+v", run)
	}
	if len(snapshots) != 1 || snapshots[0].ContentSHA256 != "abc123" || snapshots[0].Status != models.DocWebSnapshotStatusFetched {
		t.Fatalf("snapshots = %+v", snapshots)
	}
	var storedPlan models.DocCreationPlan
	if err := db.First(&storedPlan, "id = ?", planID).Error; err != nil {
		t.Fatalf("load plan: %v", err)
	}
	if !strings.Contains(storedPlan.PlanJSON, run.ID.String()) || !strings.Contains(storedPlan.PlanJSON, snapshots[0].ID.String()) {
		t.Fatalf("plan_json missing web evidence: %s", storedPlan.PlanJSON)
	}
}

func TestRunPlanWebSearchRejectsOffPolicy(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	plan := models.DocCreationPlan{
		ID:               uuid.New(),
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "查询资料",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON:         "{}",
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}
	_, _, err := NewService(NewGormRepository(db)).RunPlanWebSearch(context.Background(), userID, plan.ID, WebSearchPlanRequest{})
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("RunPlanWebSearch err = %v, want ErrInvalidRequest", err)
	}
}

func TestDiscoverPlanProjectsReturnsExplainableCandidates(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	planID := uuid.New()
	authProject := models.Project{
		ID:          uuid.New(),
		OwnerID:     userID,
		Name:        "auth-service",
		Description: "OAuth login token service",
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeGitURL,
		SourceURL:   "https://example.com/auth-service",
		Language:    "go",
	}
	billingProject := models.Project{
		ID:          uuid.New(),
		OwnerID:     uuid.New(),
		Name:        "billing-public",
		Description: "Invoice and payment module",
		Visibility:  models.VisibilityPublic,
		SourceType:  models.SourceTypeGitURL,
		SourceURL:   "https://example.com/billing",
		Language:    "typescript",
	}
	privateOther := models.Project{
		ID:          uuid.New(),
		OwnerID:     uuid.New(),
		Name:        "private-auth-shadow",
		Description: "auth private project owned by someone else",
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeGitURL,
		SourceURL:   "https://example.com/private-auth",
		Language:    "go",
	}
	plan := models.DocCreationPlan{
		ID:               planID,
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "生成 auth token login 设计",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON:         "{}",
	}
	for _, record := range []any{&authProject, &billingProject, &privateOther, &plan} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}

	updatedPlan, candidates, err := svc.DiscoverPlanProjects(userID, planID, DiscoverProjectsRequest{Limit: 5, IncludePublic: true})
	if err != nil {
		t.Fatalf("DiscoverPlanProjects: %v", err)
	}
	if len(candidates) == 0 || candidates[0].Project.ID != authProject.ID {
		t.Fatalf("candidates = %+v, want auth project first", candidates)
	}
	for _, candidate := range candidates {
		if candidate.Project.ID == privateOther.ID {
			t.Fatalf("discovery leaked another user's private project: %+v", candidates)
		}
		if candidate.Reason == "" || len(candidate.Evidence) == 0 {
			t.Fatalf("candidate missing explanation: %+v", candidate)
		}
	}
	if !strings.Contains(updatedPlan.PlanJSON, "auto_project_discovery") || !strings.Contains(updatedPlan.PlanJSON, authProject.ID.String()) {
		t.Fatalf("plan_json missing discovery payload: %s", updatedPlan.PlanJSON)
	}
}

func TestValidatePublicHTTPURLRejectsPrivateTargets(t *testing.T) {
	for _, rawURL := range []string{
		"http://127.0.0.1/admin",
		"http://localhost/admin",
		"http://10.0.0.1/metadata",
		"file:///etc/passwd",
	} {
		if err := validatePublicHTTPURL(context.Background(), rawURL); !errors.Is(err, ErrInvalidRequest) {
			t.Fatalf("validatePublicHTTPURL(%q) err = %v, want ErrInvalidRequest", rawURL, err)
		}
	}
}
