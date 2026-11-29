package project

import (
	"context"
	"errors"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin/binding"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

// mockProjectRepository is an in-memory Repository implementation. It exists
// alongside the SQLite-backed tests in service_test.go: those exercise the
// GORM repository wiring end to end, this one isolates Service's own
// branching (authorization checks, sentinel error translation, facet
// aggregation) from any real database engine.
type mockProjectRepository struct {
	projects     map[uuid.UUID]models.Project
	jobs         []models.Job
	fingerprints []models.ProjectFileFingerprint
	snapshots    []models.GraphInsightSnapshot

	createErr error
}

func newMockProjectRepository() *mockProjectRepository {
	return &mockProjectRepository{projects: map[uuid.UUID]models.Project{}}
}

var _ Repository = (*mockProjectRepository)(nil)

func (m *mockProjectRepository) Create(_ context.Context, project *models.Project) error {
	if m.createErr != nil {
		return m.createErr
	}
	if project.ID == uuid.Nil {
		project.ID = uuid.New()
	}
	now := time.Now().UTC()
	project.CreatedAt = now
	project.UpdatedAt = now
	m.projects[project.ID] = *project
	return nil
}

func (m *mockProjectRepository) FindByID(_ context.Context, id uuid.UUID) (*models.Project, error) {
	project, ok := m.projects[id]
	if !ok {
		// Service depends on this exact sentinel to translate into
		// ErrProjectNotFound (see errors.Is(err, gorm.ErrRecordNotFound)
		// in service.go), so the mock must return it verbatim.
		return nil, gorm.ErrRecordNotFound
	}
	cp := project
	return &cp, nil
}

func (m *mockProjectRepository) FindForOwner(_ context.Context, filter ProjectQueryFilter) ([]models.Project, error) {
	out := make([]models.Project, 0, len(m.projects))
	for _, p := range m.projects {
		visible := p.OwnerID == filter.OwnerID || (filter.IncludePublic && p.Visibility == models.VisibilityPublic)
		if !visible {
			continue
		}
		if q := strings.TrimSpace(filter.Q); q != "" && !strings.Contains(strings.ToLower(p.Name), strings.ToLower(q)) {
			continue
		}
		if len(filter.Visibilities) > 0 && !stringInSet(string(p.Visibility), filter.Visibilities) {
			continue
		}
		if len(filter.SourceTypes) > 0 && !stringInSet(string(p.SourceType), filter.SourceTypes) {
			continue
		}
		out = append(out, p)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

func (m *mockProjectRepository) UpdateFields(_ context.Context, id uuid.UUID, updates map[string]interface{}) error {
	project, ok := m.projects[id]
	if !ok {
		return gorm.ErrRecordNotFound
	}
	for k, v := range updates {
		switch k {
		case "name":
			project.Name = v.(string)
		case "description":
			project.Description = v.(string)
		case "visibility":
			project.Visibility = models.Visibility(v.(string))
		}
	}
	project.UpdatedAt = time.Now().UTC()
	m.projects[id] = project
	return nil
}

func (m *mockProjectRepository) Delete(_ context.Context, id uuid.UUID) error {
	if _, ok := m.projects[id]; !ok {
		return gorm.ErrRecordNotFound
	}
	delete(m.projects, id)
	return nil
}

func (m *mockProjectRepository) FindJobsByProjectIDs(_ context.Context, projectIDs []uuid.UUID, jobType models.JobType) ([]models.Job, error) {
	ids := idSet(projectIDs)
	out := make([]models.Job, 0)
	for _, j := range m.jobs {
		if ids[j.ProjectID] && j.JobType == jobType {
			out = append(out, j)
		}
	}
	// Mirrors gormRepository.FindJobsByProjectIDs: "project_id ASC,
	// created_at DESC" so the service's first-wins per-project dedup picks
	// the newest job.
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].ProjectID != out[j].ProjectID {
			return out[i].ProjectID.String() < out[j].ProjectID.String()
		}
		return out[i].CreatedAt.After(out[j].CreatedAt)
	})
	return out, nil
}

func (m *mockProjectRepository) FindFingerprintsByProjectIDs(_ context.Context, projectIDs []uuid.UUID) ([]models.ProjectFileFingerprint, error) {
	ids := idSet(projectIDs)
	out := make([]models.ProjectFileFingerprint, 0)
	for _, f := range m.fingerprints {
		if ids[f.ProjectID] {
			out = append(out, f)
		}
	}
	return out, nil
}

func (m *mockProjectRepository) FindInsightSnapshotsByProjectIDs(_ context.Context, projectIDs []uuid.UUID) ([]models.GraphInsightSnapshot, error) {
	ids := idSet(projectIDs)
	out := make([]models.GraphInsightSnapshot, 0)
	for _, s := range m.snapshots {
		if ids[s.ProjectID] {
			out = append(out, s)
		}
	}
	// Mirrors gormRepository.FindInsightSnapshotsByProjectIDs ordering so
	// the service's first-wins dedup picks the newest snapshot.
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].ProjectID != out[j].ProjectID {
			return out[i].ProjectID.String() < out[j].ProjectID.String()
		}
		return out[i].BuiltAt.After(out[j].BuiltAt)
	})
	return out, nil
}

func idSet(ids []uuid.UUID) map[uuid.UUID]bool {
	set := make(map[uuid.UUID]bool, len(ids))
	for _, id := range ids {
		set[id] = true
	}
	return set
}

func ptrTime(t time.Time) *time.Time { return &t }

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

func TestCreate_Success(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)
	ownerID := uuid.New()

	project, err := svc.Create(ownerID, CreateProjectRequest{
		Name:        "demo",
		Description: "demo project",
		Visibility:  "private",
		SourceType:  "zip_upload",
		Language:    "go",
	})

	require.NoError(t, err)
	require.NotNil(t, project)
	assert.NotEqual(t, uuid.Nil, project.ID)
	assert.Equal(t, ownerID, project.OwnerID)
	assert.Equal(t, "demo", project.Name)
	assert.Equal(t, "demo project", project.Description)
	assert.Equal(t, models.VisibilityPrivate, project.Visibility)
	assert.Equal(t, models.SourceTypeZipUpload, project.SourceType)
	assert.Equal(t, "go", project.Language)
	assert.Empty(t, project.SourceURL, "non git_url projects must not carry a source URL")

	stored, err := repo.FindByID(context.Background(), project.ID)
	require.NoError(t, err)
	assert.Equal(t, project.Name, stored.Name)
}

// TestCreate_NameTooLong asserts the validation that actually guards project
// name length. Service.Create/CreateWithContext perform no length check of
// their own (confirmed by reading service.go) -- the "max=255" rule lives on
// CreateProjectRequest's binding tag (dto.go) and is enforced by gin's
// validator at the HTTP boundary via c.ShouldBindJSON, the same way
// TestCreateProjectRequestLanguageValidation in dto_test.go already asserts
// the language oneof rule. A service-level test that fed an oversized name
// straight to svc.Create would pass trivially (the service and the mock repo
// both happily persist any length), which would not actually exercise any
// validation logic -- so this test targets the real guard instead.
func TestCreate_NameTooLong(t *testing.T) {
	base := func(name string) CreateProjectRequest {
		return CreateProjectRequest{
			Name:       name,
			Visibility: "private",
			SourceType: "zip_upload",
		}
	}

	tooLong := base(strings.Repeat("a", 256))
	err := binding.Validator.ValidateStruct(&tooLong)
	assert.Error(t, err, "name longer than 255 chars should fail struct validation")

	atLimit := base(strings.Repeat("a", 255))
	assert.NoError(t, binding.Validator.ValidateStruct(&atLimit), "name at the 255 char limit should be accepted")
}

// ---------------------------------------------------------------------------
// GetByID
// ---------------------------------------------------------------------------

func TestGetByID_NotFound(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)

	project, err := svc.GetByID(uuid.New(), uuid.New())

	assert.Nil(t, project)
	assert.ErrorIs(t, err, ErrProjectNotFound)
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

func TestUpdate_Success(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)
	ownerID := uuid.New()

	created, err := svc.Create(ownerID, CreateProjectRequest{
		Name:       "old-name",
		Visibility: "private",
		SourceType: "zip_upload",
	})
	require.NoError(t, err)

	newName := "new-name"
	newDescription := "new description"
	newVisibility := "public"

	updated, err := svc.Update(created.ID, ownerID, UpdateProjectRequest{
		Name:        &newName,
		Description: &newDescription,
		Visibility:  &newVisibility,
	})

	require.NoError(t, err)
	assert.Equal(t, "new-name", updated.Name)
	assert.Equal(t, "new description", updated.Description)
	assert.Equal(t, models.VisibilityPublic, updated.Visibility)

	// Partial update: only Name set, other fields must stay untouched.
	anotherName := "yet-another-name"
	updated2, err := svc.Update(created.ID, ownerID, UpdateProjectRequest{Name: &anotherName})
	require.NoError(t, err)
	assert.Equal(t, "yet-another-name", updated2.Name)
	assert.Equal(t, "new description", updated2.Description, "unset fields must not be clobbered")
	assert.Equal(t, models.VisibilityPublic, updated2.Visibility, "unset fields must not be clobbered")
}

func TestUpdate_NotOwner(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)
	ownerID := uuid.New()
	intruderID := uuid.New()

	created, err := svc.Create(ownerID, CreateProjectRequest{
		Name:       "mine",
		Visibility: "private",
		SourceType: "zip_upload",
	})
	require.NoError(t, err)

	newName := "hijacked"
	updated, err := svc.Update(created.ID, intruderID, UpdateProjectRequest{Name: &newName})

	assert.Nil(t, updated)
	assert.ErrorIs(t, err, ErrNotAuthorized)

	stored, err := repo.FindByID(context.Background(), created.ID)
	require.NoError(t, err)
	assert.Equal(t, "mine", stored.Name, "project must be untouched after a rejected update")
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

func TestDelete_Success(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)
	ownerID := uuid.New()

	created, err := svc.Create(ownerID, CreateProjectRequest{
		Name:       "to-delete",
		Visibility: "private",
		SourceType: "zip_upload",
	})
	require.NoError(t, err)

	err = svc.Delete(created.ID, ownerID)
	require.NoError(t, err)

	_, err = repo.FindByID(context.Background(), created.ID)
	assert.ErrorIs(t, err, gorm.ErrRecordNotFound)
}

func TestDelete_NotOwner(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)
	ownerID := uuid.New()
	intruderID := uuid.New()

	created, err := svc.Create(ownerID, CreateProjectRequest{
		Name:       "protected",
		Visibility: "private",
		SourceType: "zip_upload",
	})
	require.NoError(t, err)

	err = svc.Delete(created.ID, intruderID)
	assert.ErrorIs(t, err, ErrNotAuthorized)

	stored, err := repo.FindByID(context.Background(), created.ID)
	require.NoError(t, err, "project must still exist after a rejected delete")
	assert.Equal(t, "protected", stored.Name)
}

// ---------------------------------------------------------------------------
// ListWithFilter facet metadata
// ---------------------------------------------------------------------------

func TestListWithFilter_Facets(t *testing.T) {
	repo := newMockProjectRepository()
	svc := NewService(repo)
	ctx := context.Background()
	ownerID := uuid.New()

	analyzed := models.Project{
		OwnerID:    ownerID,
		Name:       "gin-app",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		SourceURL:  "https://github.com/gin-gonic/gin",
		Language:   "go",
	}
	require.NoError(t, repo.Create(ctx, &analyzed))

	unanalyzed := models.Project{
		OwnerID:    ownerID,
		Name:       "bare-project",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
		Language:   "go",
	}
	require.NoError(t, repo.Create(ctx, &unanalyzed))

	now := time.Date(2026, 7, 1, 10, 0, 0, 0, time.UTC)

	// Two jobs for the analyzed project: an older failed run and a newer
	// successful one. addJobMetadata dedups per-project on the newest
	// (created_at DESC) row, so the surfaced status must reflect the
	// success, not the failure.
	repo.jobs = []models.Job{
		{
			ProjectID:   analyzed.ID,
			JobType:     models.JobTypeCodeAnalysis,
			Status:      models.JobStatusFailed,
			CreatedAt:   now.Add(-time.Hour),
			CompletedAt: ptrTime(now.Add(-time.Hour)),
		},
		{
			ProjectID:   analyzed.ID,
			JobType:     models.JobTypeCodeAnalysis,
			Status:      models.JobStatusSuccess,
			CreatedAt:   now,
			CompletedAt: ptrTime(now.Add(5 * time.Minute)),
		},
	}

	repo.fingerprints = []models.ProjectFileFingerprint{
		{ProjectID: analyzed.ID, FilePath: "cmd/main.go", Language: "go"},
		{ProjectID: analyzed.ID, FilePath: "cmd/main_test.go", Language: "go"},
	}

	payload := `{
		"summary": {"entities_total": 42, "functions": 30, "loc": 500},
		"hot_libraries": [{"name": "gin", "entity_count": 9}],
		"cross_package_calls": [{"calls": 2}, {"calls": 1}],
		"entry_functions": [{"name": "main"}],
		"cyclic_packages": []
	}`
	repo.snapshots = []models.GraphInsightSnapshot{
		{ProjectID: analyzed.ID, Payload: payload, BuiltAt: now},
	}

	items, total, err := svc.ListWithFilter(ownerID, ListProjectsQuery{Page: 1, PageSize: 10})
	require.NoError(t, err)
	require.Equal(t, int64(2), total)
	require.Len(t, items, 2)

	byID := map[uuid.UUID]ProjectListItem{}
	for _, item := range items {
		byID[item.Project.ID] = item
	}

	withFacets := byID[analyzed.ID]
	assert.Equal(t, "analyzed", withFacets.Metadata.AnalysisStatus, "newest job (success) must win over the older failed one")
	require.NotNil(t, withFacets.Metadata.AnalyzedAt)
	assert.True(t, withFacets.Metadata.AnalyzedAt.Equal(now.Add(5*time.Minute)))
	assert.Equal(t, 2, withFacets.Metadata.FileCount)
	assert.Equal(t, 2, withFacets.Metadata.Languages["go"])
	assert.True(t, withFacets.Metadata.HasTests)
	assert.Equal(t, 1, withFacets.Metadata.TestFileCount)
	assert.Equal(t, "github.com", withFacets.Metadata.Host)
	require.Len(t, withFacets.Metadata.Frameworks, 1)
	assert.Equal(t, "gin", withFacets.Metadata.Frameworks[0].Name)
	assert.Equal(t, 42, withFacets.Metadata.Stats.EntitiesTotal)
	assert.Equal(t, 500, withFacets.Metadata.Stats.Loc)
	assert.Equal(t, 3, withFacets.Metadata.Architecture.CrossPackageCalls)
	assert.Equal(t, 1, withFacets.Metadata.Architecture.EntryPointCount)
	assert.False(t, withFacets.Metadata.Architecture.HasCyclicPackages)

	bare := byID[unanalyzed.ID]
	assert.Equal(t, "none", bare.Metadata.AnalysisStatus)
	assert.Nil(t, bare.Metadata.AnalyzedAt)
	assert.Equal(t, 0, bare.Metadata.FileCount)
	assert.False(t, bare.Metadata.HasTests)
	assert.Empty(t, bare.Metadata.Frameworks)

	// Facet filtering: status=analyzed should keep only the analyzed project.
	analyzedOnly, analyzedTotal, err := svc.ListWithFilter(ownerID, ListProjectsQuery{
		Page:     1,
		PageSize: 10,
		Status:   "analyzed",
	})
	require.NoError(t, err)
	require.Equal(t, int64(1), analyzedTotal)
	require.Len(t, analyzedOnly, 1)
	assert.Equal(t, analyzed.ID, analyzedOnly[0].Project.ID)
}

func TestCatalogCountsCorrectLegacyProjectMetadata(t *testing.T) {
	repo := newMockProjectRepository()
	item := models.Project{OwnerID: uuid.New(), Visibility: models.VisibilityPrivate}
	require.NoError(t, repo.Create(context.Background(), &item))
	repo.snapshots = []models.GraphInsightSnapshot{{
		ProjectID: item.ID, Payload: `{"summary":{"functions":2,"calls":7,"loc":50}}`,
	}}
	id := item.ID.String()
	catalog := &memstore.CatalogFake{Summaries: map[string][]query.CatalogTypeCount{
		id: {{Type: "Function", Count: 2}, {Type: "Struct", Count: 3}, {Type: "Interface", Count: 1}, {Type: "Field", Count: 4}, {Type: "BasicBlock", Count: 5}},
	}}
	svc := NewService(repo).WithCatalogReader(catalog)
	items, total, err := svc.ListWithFilter(item.OwnerID, ListProjectsQuery{MinEntities: 15})
	require.NoError(t, err)
	require.EqualValues(t, 1, total)
	require.Len(t, items, 1)
	stats := items[0].Metadata.Stats
	require.Equal(t, ProjectStatsResponse{EntitiesTotal: 15, Functions: 2, Structs: 3, Interfaces: 1, Fields: 4, Calls: 7, Loc: 50}, stats)
	detail, err := svc.GetItemByID(item.ID, item.OwnerID)
	require.NoError(t, err)
	require.Equal(t, stats, detail.Metadata.Stats)

	catalog.SummaryErrors = map[string]error{id: errors.New("catalog unavailable")}
	detail, err = svc.GetItemByID(item.ID, item.OwnerID)
	require.NoError(t, err)
	require.Equal(t, 2, detail.Metadata.Stats.EntitiesTotal)
	require.Equal(t, 7, detail.Metadata.Stats.Calls)
}
