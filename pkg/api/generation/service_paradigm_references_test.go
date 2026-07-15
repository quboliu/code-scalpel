package generation

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

func TestCreateRunPersistsValidatedParadigmReferencesWithoutLosingRequestConfig(t *testing.T) {
	userID := uuid.New()
	repo := newParadigmReferenceGenerationRepository(userID)
	resolver := &recordingParadigmReferenceResolver{}
	refs := []paradigmreference.Reference{{
		Kind: paradigmreference.ReferenceKindParadigm,
		ID:   uuid.NewString(),
	}}

	run, err := NewService(repo, config.GenerationConfig{}).
		WithParadigmReferenceResolver(resolver).
		CreateRun(repo.project.ID, userID, CreateGenerationRunRequest{
			Mode:                "document",
			TargetKind:          "architecture-note",
			DiagramSetID:        repo.diagramSet.ID.String(),
			DiagramSetVersionID: repo.version.ID.String(),
			SourceJobID:         stringPointer(repo.sourceJob.ID.String()),
			ModelProvider:       "rule-based",
			RequestConfig:       json.RawMessage(`{"goal":"preserve me","nested":{"enabled":true}}`),
			ParadigmReferences:  refs,
		})
	if err != nil {
		t.Fatalf("CreateRun: %v", err)
	}
	if resolver.ownerID != userID {
		t.Fatalf("resolver owner = %s, want %s", resolver.ownerID, userID)
	}
	if len(resolver.refs) != 1 || resolver.refs[0] != refs[0] {
		t.Fatalf("resolver refs = %+v, want %+v", resolver.refs, refs)
	}

	var stored map[string]any
	if err := json.Unmarshal([]byte(run.RequestConfig), &stored); err != nil {
		t.Fatalf("decode request_config: %v", err)
	}
	if stored["goal"] != "preserve me" {
		t.Fatalf("goal = %#v, want preserved sibling", stored["goal"])
	}
	nested, ok := stored["nested"].(map[string]any)
	if !ok || nested["enabled"] != true {
		t.Fatalf("nested sibling = %#v, want preserved", stored["nested"])
	}
	rawRefs, ok := stored["paradigm_references"].([]any)
	if !ok || len(rawRefs) != 1 {
		t.Fatalf("paradigm_references = %#v, want one persisted ref", stored["paradigm_references"])
	}
	rawRef, ok := rawRefs[0].(map[string]any)
	if !ok || rawRef["kind"] != "paradigm" || rawRef["id"] != refs[0].ID {
		t.Fatalf("persisted ref = %#v, want exact request ref", rawRefs[0])
	}
}

func TestCreateRunTreatsTopLevelParadigmReferencesAsTheOnlyTrustedSource(t *testing.T) {
	userID := uuid.New()
	repo := newParadigmReferenceGenerationRepository(userID)
	resolver := &recordingParadigmReferenceResolver{}
	service := NewService(repo, config.GenerationConfig{}).WithParadigmReferenceResolver(resolver)

	run, err := service.CreateRun(repo.project.ID, userID, CreateGenerationRunRequest{
		Mode:                "document",
		TargetKind:          "architecture-note",
		DiagramSetID:        repo.diagramSet.ID.String(),
		DiagramSetVersionID: repo.version.ID.String(),
		SourceJobID:         stringPointer(repo.sourceJob.ID.String()),
		ModelProvider:       "rule-based",
		RequestConfig: json.RawMessage(`{
			"goal":"keep this",
			"paradigm_references":[{"kind":"paradigm","id":"` + uuid.NewString() + `"}]
		}`),
	})
	if err != nil {
		t.Fatalf("CreateRun: %v", err)
	}
	if len(resolver.refs) != 0 {
		t.Fatalf("resolver trusted nested request_config refs: %+v", resolver.refs)
	}
	var stored map[string]any
	if err := json.Unmarshal([]byte(run.RequestConfig), &stored); err != nil {
		t.Fatalf("decode request config: %v", err)
	}
	if stored["goal"] != "keep this" {
		t.Fatalf("goal = %#v, want sibling preserved", stored["goal"])
	}
	if _, exists := stored["paradigm_references"]; exists {
		t.Fatalf("unvalidated nested paradigm_references remained in request_config: %#v", stored)
	}
}

func TestCreateRunMapsParadigmReferenceErrorsToContractStatus(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for name, tc := range map[string]struct {
		resolverErr error
		wantStatus  int
	}{
		"invalid reference": {
			resolverErr: paradigmreference.ErrInvalidReference,
			wantStatus:  http.StatusBadRequest,
		},
		"missing or foreign reference": {
			resolverErr: paradigmreference.ErrReferenceNotFound,
			wantStatus:  http.StatusNotFound,
		},
	} {
		t.Run(name, func(t *testing.T) {
			userID := uuid.New()
			repo := newParadigmReferenceGenerationRepository(userID)
			service := NewService(repo, config.GenerationConfig{}).
				WithParadigmReferenceResolver(&recordingParadigmReferenceResolver{err: tc.resolverErr})
			handler := NewHandler(service)
			router := gin.New()
			router.POST("/projects/:id/generation/runs", func(c *gin.Context) {
				c.Set(middleware.ContextKeyUserID, userID)
				handler.CreateRun(c)
			})

			body, err := json.Marshal(CreateGenerationRunRequest{
				Mode:                "document",
				TargetKind:          "architecture-note",
				DiagramSetID:        repo.diagramSet.ID.String(),
				DiagramSetVersionID: repo.version.ID.String(),
				SourceJobID:         stringPointer(repo.sourceJob.ID.String()),
				ModelProvider:       "rule-based",
				ParadigmReferences: []paradigmreference.Reference{{
					Kind: paradigmreference.ReferenceKindParadigm,
					ID:   uuid.NewString(),
				}},
			})
			if err != nil {
				t.Fatalf("marshal request: %v", err)
			}
			request := httptest.NewRequest(http.MethodPost, "/projects/"+repo.project.ID.String()+"/generation/runs", bytes.NewReader(body))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			router.ServeHTTP(response, request)

			if response.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d; body=%s", response.Code, tc.wantStatus, response.Body.String())
			}
			if len(repo.runs) != 0 {
				t.Fatalf("invalid reference created %d run(s)", len(repo.runs))
			}
		})
	}
}

func TestRetryRunPreservesParadigmReferencesForWorkerRevalidation(t *testing.T) {
	userID := uuid.New()
	repo := newParadigmReferenceGenerationRepository(userID)
	resolver := &recordingParadigmReferenceResolver{}
	service := NewService(repo, config.GenerationConfig{}).WithParadigmReferenceResolver(resolver)
	refID := uuid.NewString()
	original, err := service.CreateRun(repo.project.ID, userID, CreateGenerationRunRequest{
		Mode:                "document",
		TargetKind:          "architecture-note",
		DiagramSetID:        repo.diagramSet.ID.String(),
		DiagramSetVersionID: repo.version.ID.String(),
		SourceJobID:         stringPointer(repo.sourceJob.ID.String()),
		ModelProvider:       "rule-based",
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   refID,
		}},
	})
	if err != nil {
		t.Fatalf("CreateRun: %v", err)
	}
	terminal := repo.runs[original.ID]
	terminal.Status = "failed"
	repo.runs[original.ID] = terminal

	retry, err := service.RetryRun(original.ID, userID)
	if err != nil {
		t.Fatalf("RetryRun: %v", err)
	}
	var configPayload struct {
		ParadigmReferences []paradigmreference.Reference `json:"paradigm_references"`
	}
	if err := json.Unmarshal([]byte(retry.RequestConfig), &configPayload); err != nil {
		t.Fatalf("decode retry request config: %v", err)
	}
	if len(configPayload.ParadigmReferences) != 1 || configPayload.ParadigmReferences[0].ID != refID {
		t.Fatalf("retry refs = %+v, want original %s", configPayload.ParadigmReferences, refID)
	}
}

func TestRevisionRunPreservesParadigmReferencesWhileAddingLineage(t *testing.T) {
	userID := uuid.New()
	repo := newParadigmReferenceGenerationRepository(userID)
	service := NewService(repo, config.GenerationConfig{}).
		WithParadigmReferenceResolver(&recordingParadigmReferenceResolver{})
	refID := uuid.NewString()
	original, err := service.CreateRun(repo.project.ID, userID, CreateGenerationRunRequest{
		Mode:                "document",
		TargetKind:          "architecture-note",
		DiagramSetID:        repo.diagramSet.ID.String(),
		DiagramSetVersionID: repo.version.ID.String(),
		SourceJobID:         stringPointer(repo.sourceJob.ID.String()),
		ModelProvider:       "rule-based",
		RequestConfig:       json.RawMessage(`{"goal":"revise safely"}`),
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   refID,
		}},
	})
	if err != nil {
		t.Fatalf("CreateRun: %v", err)
	}
	artifactID := uuid.New()
	repo.artifacts[artifactID] = models.GenerationArtifact{
		ID:              artifactID,
		GenerationRunID: original.ID,
		ProjectID:       repo.project.ID,
	}

	revision, err := service.CreateRevisionRunFromArtifact(artifactID, userID, "tighten the conclusion")
	if err != nil {
		t.Fatalf("CreateRevisionRunFromArtifact: %v", err)
	}
	var configPayload struct {
		Goal               string                        `json:"goal"`
		ParentArtifactID   string                        `json:"parent_artifact_id"`
		RevisionComment    string                        `json:"revision_comment"`
		ParadigmReferences []paradigmreference.Reference `json:"paradigm_references"`
	}
	if err := json.Unmarshal([]byte(revision.RequestConfig), &configPayload); err != nil {
		t.Fatalf("decode revision request config: %v", err)
	}
	if configPayload.Goal != "revise safely" || configPayload.ParentArtifactID != artifactID.String() || configPayload.RevisionComment != "tighten the conclusion" {
		t.Fatalf("revision config lost lineage/siblings: %+v", configPayload)
	}
	if len(configPayload.ParadigmReferences) != 1 || configPayload.ParadigmReferences[0].ID != refID {
		t.Fatalf("revision refs = %+v, want original %s", configPayload.ParadigmReferences, refID)
	}
}

type recordingParadigmReferenceResolver struct {
	ownerID uuid.UUID
	refs    []paradigmreference.Reference
	result  paradigmreference.Result
	err     error
}

func (r *recordingParadigmReferenceResolver) Resolve(_ context.Context, ownerID uuid.UUID, refs []paradigmreference.Reference) (paradigmreference.Result, error) {
	r.ownerID = ownerID
	r.refs = append([]paradigmreference.Reference(nil), refs...)
	return r.result, r.err
}

type paradigmReferenceGenerationRepository struct {
	project    models.Project
	diagramSet models.DiagramSet
	version    models.DiagramSetVersion
	sourceJob  models.Job
	runs       map[uuid.UUID]models.GenerationRun
	artifacts  map[uuid.UUID]models.GenerationArtifact
}

func newParadigmReferenceGenerationRepository(ownerID uuid.UUID) *paradigmReferenceGenerationRepository {
	projectID := uuid.New()
	diagramSetID := uuid.New()
	now := time.Now().UTC()
	return &paradigmReferenceGenerationRepository{
		project: models.Project{
			ID:         projectID,
			OwnerID:    ownerID,
			Name:       "Generation project",
			Visibility: models.VisibilityPrivate,
		},
		diagramSet: models.DiagramSet{
			ID:         diagramSetID,
			OwnerID:    ownerID,
			Name:       "Document template",
			Engine:     "markdown",
			SourceKind: models.DiagramSourceUser,
		},
		version: models.DiagramSetVersion{
			ID:           uuid.New(),
			DiagramSetID: diagramSetID,
			VersionNo:    1,
			TemplateBody: "# Template",
		},
		sourceJob: models.Job{
			ID:          uuid.New(),
			ProjectID:   projectID,
			Status:      models.JobStatusSuccess,
			CommitHash:  "0123456789abcdef",
			CompletedAt: &now,
		},
		runs:      map[uuid.UUID]models.GenerationRun{},
		artifacts: map[uuid.UUID]models.GenerationArtifact{},
	}
}

func (r *paradigmReferenceGenerationRepository) CreateRun(_ context.Context, run *models.GenerationRun) error {
	if run.ID == uuid.Nil {
		run.ID = uuid.New()
	}
	now := time.Now().UTC()
	run.CreatedAt = now
	run.UpdatedAt = now
	r.runs[run.ID] = *run
	return nil
}

func (r *paradigmReferenceGenerationRepository) GetRunWithRelations(_ context.Context, runID uuid.UUID) (*models.GenerationRun, error) {
	run, ok := r.runs[runID]
	if !ok {
		return nil, errors.New("run not found")
	}
	run.DiagramSet = r.diagramSet
	run.DiagramSetVersion = r.version
	run.SourceJob = &r.sourceJob
	return &run, nil
}

func (r *paradigmReferenceGenerationRepository) ListRunsByProject(context.Context, uuid.UUID) ([]models.GenerationRun, error) {
	return nil, nil
}

func (r *paradigmReferenceGenerationRepository) CancelRun(context.Context, uuid.UUID, time.Time) (int64, error) {
	return 0, nil
}

func (r *paradigmReferenceGenerationRepository) FindArtifactByID(_ context.Context, artifactID uuid.UUID) (*models.GenerationArtifact, error) {
	artifact, ok := r.artifacts[artifactID]
	if !ok {
		return nil, errors.New("artifact not found")
	}
	return &artifact, nil
}

func (r *paradigmReferenceGenerationRepository) FindProjectByID(_ context.Context, projectID uuid.UUID) (*models.Project, error) {
	if projectID != r.project.ID {
		return nil, errors.New("project not found")
	}
	project := r.project
	return &project, nil
}

func (r *paradigmReferenceGenerationRepository) FindDiagramSetByID(_ context.Context, diagramSetID uuid.UUID) (*models.DiagramSet, error) {
	if diagramSetID != r.diagramSet.ID {
		return nil, errors.New("diagram set not found")
	}
	diagramSet := r.diagramSet
	return &diagramSet, nil
}

func (r *paradigmReferenceGenerationRepository) FindDiagramSetVersionByID(_ context.Context, versionID uuid.UUID) (*models.DiagramSetVersion, error) {
	if versionID != r.version.ID {
		return nil, errors.New("version not found")
	}
	version := r.version
	return &version, nil
}

func (r *paradigmReferenceGenerationRepository) CountDocumentsByIDs(context.Context, []uuid.UUID) (int64, error) {
	return 0, nil
}

func (r *paradigmReferenceGenerationRepository) FindJobByIDAndProject(_ context.Context, jobID, projectID uuid.UUID) (*models.Job, error) {
	if jobID != r.sourceJob.ID || projectID != r.sourceJob.ProjectID {
		return nil, errors.New("job not found")
	}
	job := r.sourceJob
	return &job, nil
}

func (r *paradigmReferenceGenerationRepository) FindLatestSuccessfulJobForProject(_ context.Context, projectID uuid.UUID) (*models.Job, error) {
	if projectID != r.sourceJob.ProjectID {
		return nil, errors.New("job not found")
	}
	job := r.sourceJob
	return &job, nil
}

func stringPointer(value string) *string { return &value }
