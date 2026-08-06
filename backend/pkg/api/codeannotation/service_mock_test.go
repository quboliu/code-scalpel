package codeannotation

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// mockAnnotationRepository is a hand-written stub implementing Repository.
// Unlike service_test.go (which exercises Service against a real
// SQLite-backed GormRepository), this mock lets each test control exactly
// what the persistence layer returns without touching a database. findErr
// defaults to gorm.ErrRecordNotFound, mirroring what GORM's First() returns
// on a miss, since Service relies on errors.Is(err, gorm.ErrRecordNotFound)
// to distinguish "not found" from other failures.
type mockAnnotationRepository struct {
	project    *models.Project
	projectErr error

	listItems []models.CodeAnnotation
	listErr   error
	listCalls []string // filePath argument recorded per ListByProject call

	createErr error
	created   []models.CodeAnnotation

	findItem *models.CodeAnnotation
	findErr  error

	saveErr error
	saved   []models.CodeAnnotation

	deleteRows int64
	deleteErr  error
}

func newMockAnnotationRepository() *mockAnnotationRepository {
	return &mockAnnotationRepository{
		findErr: gorm.ErrRecordNotFound,
	}
}

func (m *mockAnnotationRepository) FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	if m.projectErr != nil {
		return nil, m.projectErr
	}
	return m.project, nil
}

func (m *mockAnnotationRepository) ListByProject(ctx context.Context, projectID uuid.UUID, filePath string) ([]models.CodeAnnotation, error) {
	m.listCalls = append(m.listCalls, filePath)
	if m.listErr != nil {
		return nil, m.listErr
	}
	return m.listItems, nil
}

func (m *mockAnnotationRepository) Create(ctx context.Context, annotation *models.CodeAnnotation) error {
	if m.createErr != nil {
		return m.createErr
	}
	if annotation.ID == uuid.Nil {
		annotation.ID = uuid.New()
	}
	m.created = append(m.created, *annotation)
	return nil
}

func (m *mockAnnotationRepository) FindByIDForProject(ctx context.Context, annotationID, projectID uuid.UUID) (*models.CodeAnnotation, error) {
	if m.findErr != nil {
		return nil, m.findErr
	}
	return m.findItem, nil
}

func (m *mockAnnotationRepository) Save(ctx context.Context, annotation *models.CodeAnnotation) error {
	if m.saveErr != nil {
		return m.saveErr
	}
	m.saved = append(m.saved, *annotation)
	return nil
}

func (m *mockAnnotationRepository) DeleteByIDForProject(ctx context.Context, annotationID, projectID uuid.UUID) (int64, error) {
	if m.deleteErr != nil {
		return 0, m.deleteErr
	}
	return m.deleteRows, nil
}

func TestCreate_Success(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID, Visibility: models.VisibilityPrivate}
	svc := NewService(repo)

	got, err := svc.Create(context.Background(), projectID, ownerID, CreateRequest{
		FilePath:     " src/main.go ",
		StartLine:    10,
		EndLine:      12,
		BodyMarkdown: "  needs review  ",
	})

	require.NoError(t, err)
	require.NotNil(t, got)
	assert.Equal(t, "src/main.go", got.FilePath)
	assert.Equal(t, "needs review", got.BodyMarkdown)
	assert.Equal(t, models.CodeAnnotationStatusOpen, got.Status)
	assert.Equal(t, ownerID, got.CreatedBy)
	assert.Equal(t, ownerID, got.UpdatedBy)
	assert.NotEqual(t, uuid.Nil, got.ID)
	require.Len(t, repo.created, 1)
}

func TestCreate_InvalidInput(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID}
	svc := NewService(repo)

	_, err := svc.Create(context.Background(), projectID, ownerID, CreateRequest{
		FilePath:     "main.go",
		StartLine:    1,
		EndLine:      1,
		BodyMarkdown: "   ", // required field blank after trim
	})

	assert.ErrorIs(t, err, ErrInvalidBody)
	assert.Empty(t, repo.created)
}

func TestUpdate_Success(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	annotationID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID}
	repo.findErr = nil
	repo.findItem = &models.CodeAnnotation{
		ID:           annotationID,
		ProjectID:    projectID,
		FilePath:     "main.go",
		StartLine:    1,
		EndLine:      2,
		BodyMarkdown: "old",
		Status:       models.CodeAnnotationStatusOpen,
		CreatedBy:    ownerID,
		UpdatedBy:    ownerID,
	}
	svc := NewService(repo)

	newBody := "resolved after review"
	newStatus := models.CodeAnnotationStatusResolved
	updated, err := svc.Update(context.Background(), projectID, ownerID, annotationID, UpdateRequest{
		BodyMarkdown: &newBody,
		Status:       &newStatus,
	})

	require.NoError(t, err)
	require.NotNil(t, updated)
	assert.Equal(t, newBody, updated.BodyMarkdown)
	assert.Equal(t, newStatus, updated.Status)
	assert.Equal(t, ownerID, updated.UpdatedBy)
	require.Len(t, repo.saved, 1)
}

func TestUpdate_NotOwner(t *testing.T) {
	ownerID := uuid.New()
	otherID := uuid.New()
	projectID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID, Visibility: models.VisibilityPublic}
	svc := NewService(repo)

	newBody := "hijacked"
	_, err := svc.Update(context.Background(), projectID, otherID, uuid.New(), UpdateRequest{
		BodyMarkdown: &newBody,
	})

	assert.ErrorIs(t, err, ErrNotAuthorized)
	assert.Empty(t, repo.saved)
}

func TestDelete_Success(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID}
	repo.deleteRows = 1
	svc := NewService(repo)

	err := svc.Delete(context.Background(), projectID, ownerID, uuid.New())

	assert.NoError(t, err)
}

func TestDelete_NotFound(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID}
	repo.deleteRows = 0 // no row affected -> not found
	svc := NewService(repo)

	err := svc.Delete(context.Background(), projectID, ownerID, uuid.New())

	assert.ErrorIs(t, err, ErrAnnotationNotFound)
}

func TestList_ByFilePath(t *testing.T) {
	ownerID := uuid.New()
	projectID := uuid.New()
	repo := newMockAnnotationRepository()
	repo.project = &models.Project{ID: projectID, OwnerID: ownerID}
	want := []models.CodeAnnotation{
		{ID: uuid.New(), ProjectID: projectID, FilePath: "src/main.go"},
	}
	repo.listItems = want
	svc := NewService(repo)

	got, err := svc.List(context.Background(), projectID, ownerID, " src/main.go ")

	require.NoError(t, err)
	assert.Equal(t, want, got)
	require.Len(t, repo.listCalls, 1)
	assert.Equal(t, "src/main.go", repo.listCalls[0])
}
