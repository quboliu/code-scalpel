package generation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

var (
	ErrGenerationRunNotFound               = errors.New("generation run not found")
	ErrGenerationArtifactNotFound          = errors.New("generation artifact not found")
	ErrGenerationProjectNotFound           = errors.New("project not found")
	ErrGenerationNotAuthorized             = errors.New("not authorized to access this generation run")
	ErrGenerationRunNotCancellable         = errors.New("generation run is not cancellable")
	ErrGenerationRunNotRetryable           = errors.New("generation run is not retryable")
	ErrGenerationDiagramSetNotFound        = errors.New("diagram set not found")
	ErrGenerationDiagramSetVersionNotFound = errors.New("diagram set version not found")
	ErrGenerationDiagramSetVersionMismatch = errors.New("diagram set version does not belong to diagram set")
	ErrGenerationReferenceDocumentNotFound = errors.New("reference document not found")
	ErrGenerationSourceJobNotFound         = errors.New("source analysis job not found")
	ErrGenerationSourceJobRequired         = errors.New("successful source analysis job required")
	ErrGenerationSourceJobNotSuccessful    = errors.New("source analysis job is not successful")
	ErrGenerationSourceFingerprintMissing  = errors.New("source fingerprint missing")
	ErrGenerationUnsupportedProvider       = errors.New("unsupported generation provider")
	ErrGenerationProviderNotConfigured     = errors.New("generation provider is not configured")
	ErrInvalidJSONPayload                  = errors.New("invalid JSON payload")
)

// Service handles generation run business logic.
type Service struct {
	repo                      Repository
	cfg                       config.GenerationConfig
	runtimeConfig             *runtimeconfig.Store
	paradigmReferenceResolver ParadigmReferenceResolver
}

// ParadigmReferenceResolver validates owner-scoped S4a references and resolves
// the current paradigm bodies used later by the asynchronous worker.
type ParadigmReferenceResolver interface {
	Resolve(context.Context, uuid.UUID, []paradigmreference.Reference) (paradigmreference.Result, error)
}

// NewService creates a new generation service.
func NewService(repo Repository, cfg config.GenerationConfig) *Service {
	return &Service{repo: repo, cfg: cfg}
}

// WithRuntimeConfig makes new generation runs default to the active runtime config.
func (s *Service) WithRuntimeConfig(store *runtimeconfig.Store) *Service {
	s.runtimeConfig = store
	return s
}

// WithParadigmReferenceResolver enables fail-closed validation for direct
// generation requests carrying paradigm references.
func (s *Service) WithParadigmReferenceResolver(resolver ParadigmReferenceResolver) *Service {
	s.paradigmReferenceResolver = resolver
	return s
}

// CreateRun creates a new generation run.
func (s *Service) CreateRun(projectID, userID uuid.UUID, req CreateGenerationRunRequest) (*models.GenerationRun, error) {
	ctx := context.Background()

	project, err := s.findProjectForWrite(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}

	diagramSetID, err := uuid.Parse(strings.TrimSpace(req.DiagramSetID))
	if err != nil {
		return nil, ErrGenerationDiagramSetNotFound
	}
	diagramSet, err := s.findVisibleDiagramSet(ctx, diagramSetID, userID)
	if err != nil {
		return nil, err
	}

	versionID, err := uuid.Parse(strings.TrimSpace(req.DiagramSetVersionID))
	if err != nil {
		return nil, ErrGenerationDiagramSetVersionNotFound
	}
	version, err := s.findDiagramSetVersion(ctx, versionID)
	if err != nil {
		return nil, err
	}
	if version.DiagramSetID != diagramSet.ID {
		return nil, ErrGenerationDiagramSetVersionMismatch
	}

	// D3 reference documents (0~5)
	refDocIDsJSON, err := s.validateAndSerializeReferenceDocumentIDs(ctx, req.ReferenceDocumentIDs)
	if err != nil {
		return nil, err
	}

	sourceJob, err := s.resolveSourceJob(ctx, project.ID, req.SourceJobID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(sourceJob.CommitHash) == "" {
		return nil, ErrGenerationSourceFingerprintMissing
	}

	requestConfig, err := normalizeJSON(req.RequestConfig, "{}")
	if err != nil {
		return nil, err
	}
	requestConfig, err = s.validateAndMergeParadigmReferences(ctx, userID, requestConfig, req.ParadigmReferences)
	if err != nil {
		return nil, err
	}

	modelProvider, modelName, err := s.resolveProviderDefaults(req.ModelProvider, req.ModelName)
	if err != nil {
		return nil, err
	}

	run := models.GenerationRun{
		ProjectID:            project.ID,
		RequestedBy:          userID,
		Mode:                 req.Mode,
		TargetKind:           strings.TrimSpace(req.TargetKind),
		Status:               "pending",
		DiagramSetID:         diagramSet.ID,
		DiagramSetVersionID:  version.ID,
		ReferenceDocumentIDs: refDocIDsJSON,
		SourceJobID:          &sourceJob.ID,
		SourceFingerprint:    strings.TrimSpace(sourceJob.CommitHash),
		ModelProvider:        modelProvider,
		ModelName:            modelName,
		OutputLanguage:       defaultString(req.OutputLanguage, "zh"),
		RequestConfig:        requestConfig,
		ContextPlan:          "{}",
	}

	if err := s.repo.CreateRun(ctx, &run); err != nil {
		return nil, err
	}

	return s.getRunWithRelations(ctx, run.ID)
}

// ListRuns lists generation runs for a project.
func (s *Service) ListRuns(projectID, userID uuid.UUID) ([]models.GenerationRun, error) {
	ctx := context.Background()

	project, err := s.findProjectForRead(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}

	runs, err := s.repo.ListRunsByProject(ctx, project.ID)
	if err != nil {
		return nil, err
	}

	return runs, nil
}

// GetRun retrieves one generation run by ID.
func (s *Service) GetRun(runID, userID uuid.UUID) (*models.GenerationRun, error) {
	ctx := context.Background()

	run, err := s.getRunWithRelations(ctx, runID)
	if err != nil {
		return nil, err
	}

	project, err := s.findProjectForRead(ctx, run.ProjectID, userID)
	if err != nil {
		if errors.Is(err, ErrGenerationProjectNotFound) {
			return nil, ErrGenerationRunNotFound
		}
		return nil, err
	}
	if project.ID != run.ProjectID {
		return nil, ErrGenerationRunNotFound
	}

	return run, nil
}

// CancelRun cancels a pending or running generation run owned by the caller.
func (s *Service) CancelRun(runID, userID uuid.UUID) (*models.GenerationRun, error) {
	ctx := context.Background()

	run, err := s.getRunWithRelations(ctx, runID)
	if err != nil {
		return nil, err
	}

	if _, err := s.findProjectForWrite(ctx, run.ProjectID, userID); err != nil {
		if errors.Is(err, ErrGenerationProjectNotFound) {
			return nil, ErrGenerationRunNotFound
		}
		return nil, err
	}

	if run.Status != "pending" && run.Status != "running" {
		return nil, ErrGenerationRunNotCancellable
	}

	now := nowUTC()
	rowsAffected, err := s.repo.CancelRun(ctx, run.ID, now)
	if err != nil {
		return nil, err
	}
	if rowsAffected == 0 {
		return nil, ErrGenerationRunNotCancellable
	}

	return s.getRunWithRelations(ctx, run.ID)
}

// RetryRun clones a completed generation run into a fresh pending run.
func (s *Service) RetryRun(runID, userID uuid.UUID) (*models.GenerationRun, error) {
	ctx := context.Background()

	run, err := s.getRunWithRelations(ctx, runID)
	if err != nil {
		return nil, err
	}

	project, err := s.findProjectForWrite(ctx, run.ProjectID, userID)
	if err != nil {
		if errors.Is(err, ErrGenerationProjectNotFound) {
			return nil, ErrGenerationRunNotFound
		}
		return nil, err
	}

	switch run.Status {
	case "success", "failed", "canceled":
	default:
		return nil, ErrGenerationRunNotRetryable
	}

	diagramSet, err := s.findVisibleDiagramSet(ctx, run.DiagramSetID, userID)
	if err != nil {
		return nil, err
	}

	version, err := s.findDiagramSetVersion(ctx, run.DiagramSetVersionID)
	if err != nil {
		return nil, err
	}
	if version.DiagramSetID != diagramSet.ID {
		return nil, ErrGenerationDiagramSetVersionMismatch
	}

	if run.SourceJobID == nil {
		return nil, ErrGenerationSourceJobRequired
	}
	sourceJobID := run.SourceJobID.String()
	sourceJob, err := s.resolveSourceJob(ctx, project.ID, &sourceJobID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(sourceJob.CommitHash) == "" {
		return nil, ErrGenerationSourceFingerprintMissing
	}

	cloned := models.GenerationRun{
		ProjectID:            project.ID,
		RequestedBy:          userID,
		Mode:                 run.Mode,
		TargetKind:           run.TargetKind,
		Status:               "pending",
		DiagramSetID:         diagramSet.ID,
		DiagramSetVersionID:  version.ID,
		ReferenceDocumentIDs: defaultString(run.ReferenceDocumentIDs, "[]"),
		SourceJobID:          &sourceJob.ID,
		SourceFingerprint:    strings.TrimSpace(sourceJob.CommitHash),
		ModelProvider:        run.ModelProvider,
		ModelName:            run.ModelName,
		OutputLanguage:       run.OutputLanguage,
		RequestConfig:        defaultString(run.RequestConfig, "{}"),
		ContextPlan:          "{}",
		ErrorMessage:         "",
	}

	if err := s.repo.CreateRun(ctx, &cloned); err != nil {
		return nil, err
	}

	return s.getRunWithRelations(ctx, cloned.ID)
}

// CreateRevisionRunFromArtifact clones an artifact's source run into a new pending revision run.
func (s *Service) CreateRevisionRunFromArtifact(artifactID, userID uuid.UUID, comment string) (*models.GenerationRun, error) {
	ctx := context.Background()

	artifact, err := s.repo.FindArtifactByID(ctx, artifactID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationArtifactNotFound
		}
		return nil, err
	}

	project, err := s.findProjectForWrite(ctx, artifact.ProjectID, userID)
	if err != nil {
		if errors.Is(err, ErrGenerationProjectNotFound) {
			return nil, ErrGenerationArtifactNotFound
		}
		return nil, err
	}

	run, err := s.getRunWithRelations(ctx, artifact.GenerationRunID)
	if err != nil {
		if errors.Is(err, ErrGenerationRunNotFound) {
			return nil, ErrGenerationArtifactNotFound
		}
		return nil, err
	}

	diagramSet, err := s.findVisibleDiagramSet(ctx, run.DiagramSetID, userID)
	if err != nil {
		return nil, err
	}

	version, err := s.findDiagramSetVersion(ctx, run.DiagramSetVersionID)
	if err != nil {
		return nil, err
	}
	if version.DiagramSetID != diagramSet.ID {
		return nil, ErrGenerationDiagramSetVersionMismatch
	}

	if run.SourceJobID == nil {
		return nil, ErrGenerationSourceJobRequired
	}
	sourceJobID := run.SourceJobID.String()
	sourceJob, err := s.resolveSourceJob(ctx, project.ID, &sourceJobID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(sourceJob.CommitHash) == "" {
		return nil, ErrGenerationSourceFingerprintMissing
	}

	requestConfig, err := mergeRevisionRequestConfig(run.RequestConfig, artifact.ID, comment)
	if err != nil {
		return nil, err
	}

	cloned := models.GenerationRun{
		ProjectID:            project.ID,
		RequestedBy:          userID,
		Mode:                 run.Mode,
		TargetKind:           run.TargetKind,
		Status:               "pending",
		DiagramSetID:         diagramSet.ID,
		DiagramSetVersionID:  version.ID,
		ReferenceDocumentIDs: defaultString(run.ReferenceDocumentIDs, "[]"),
		SourceJobID:          &sourceJob.ID,
		SourceFingerprint:    strings.TrimSpace(sourceJob.CommitHash),
		ModelProvider:        run.ModelProvider,
		ModelName:            run.ModelName,
		OutputLanguage:       run.OutputLanguage,
		RequestConfig:        requestConfig,
		ContextPlan:          "{}",
		ErrorMessage:         "",
	}

	if err := s.repo.CreateRun(ctx, &cloned); err != nil {
		return nil, err
	}

	return s.getRunWithRelations(ctx, cloned.ID)
}

func (s *Service) getRunWithRelations(ctx context.Context, runID uuid.UUID) (*models.GenerationRun, error) {
	run, err := s.repo.GetRunWithRelations(ctx, runID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationRunNotFound
		}
		return nil, err
	}

	return run, nil
}

func (s *Service) findProjectForWrite(ctx context.Context, projectID, userID uuid.UUID) (*models.Project, error) {
	project, err := s.repo.FindProjectByID(ctx, projectID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationProjectNotFound
		}
		return nil, err
	}
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrGenerationNotAuthorized
	}
	return project, nil
}

func (s *Service) findProjectForRead(ctx context.Context, projectID, userID uuid.UUID) (*models.Project, error) {
	project, err := s.repo.FindProjectByID(ctx, projectID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationProjectNotFound
		}
		return nil, err
	}
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrGenerationNotAuthorized
	}
	return project, nil
}

// findVisibleDiagramSet returns a DiagramSet visible to the given user. Builtin
// sets are visible to everyone; user-owned sets are visible only to the owner.
//
// task 202605191058: replaces findVisibleTemplate. DiagramSet has no
// "visibility" column (legacy templates did) — visibility is derived from
// SourceKind (builtin = visible to all) + OwnerID.
func (s *Service) findVisibleDiagramSet(ctx context.Context, diagramSetID, userID uuid.UUID) (*models.DiagramSet, error) {
	ds, err := s.repo.FindDiagramSetByID(ctx, diagramSetID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationDiagramSetNotFound
		}
		return nil, err
	}
	if ds.SourceKind == models.DiagramSourceBuiltin {
		return ds, nil
	}
	if authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(ds.OwnerID)) {
		return ds, nil
	}
	return nil, ErrGenerationDiagramSetNotFound
}

func (s *Service) findDiagramSetVersion(ctx context.Context, versionID uuid.UUID) (*models.DiagramSetVersion, error) {
	version, err := s.repo.FindDiagramSetVersionByID(ctx, versionID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationDiagramSetVersionNotFound
		}
		return nil, err
	}
	return version, nil
}

// validateAndSerializeReferenceDocumentIDs verifies each id exists and returns
// a jsonb-ready string array. Returns "[]" for empty input.
//
// task 202605191058 D3: documents are attached as supplementary prompt context.
func (s *Service) validateAndSerializeReferenceDocumentIDs(ctx context.Context, rawIDs []string) (string, error) {
	if len(rawIDs) == 0 {
		return "[]", nil
	}
	parsed := make([]uuid.UUID, 0, len(rawIDs))
	for _, raw := range rawIDs {
		id, err := uuid.Parse(strings.TrimSpace(raw))
		if err != nil {
			return "", ErrGenerationReferenceDocumentNotFound
		}
		parsed = append(parsed, id)
	}
	count, err := s.repo.CountDocumentsByIDs(ctx, parsed)
	if err != nil {
		return "", err
	}
	if int(count) != len(parsed) {
		return "", ErrGenerationReferenceDocumentNotFound
	}
	encoded, err := json.Marshal(rawIDs)
	if err != nil {
		return "", ErrInvalidJSONPayload
	}
	return string(encoded), nil
}

func (s *Service) resolveSourceJob(ctx context.Context, projectID uuid.UUID, rawSourceJobID *string) (*models.Job, error) {
	if rawSourceJobID != nil && strings.TrimSpace(*rawSourceJobID) != "" {
		sourceJobID, err := uuid.Parse(strings.TrimSpace(*rawSourceJobID))
		if err != nil {
			return nil, ErrGenerationSourceJobNotFound
		}

		job, err := s.repo.FindJobByIDAndProject(ctx, sourceJobID, projectID)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrGenerationSourceJobNotFound
			}
			return nil, err
		}
		if job.Status != models.JobStatusSuccess {
			return nil, ErrGenerationSourceJobNotSuccessful
		}
		return job, nil
	}

	latestSuccess, err := s.repo.FindLatestSuccessfulJobForProject(ctx, projectID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationSourceJobRequired
		}
		return nil, err
	}
	return latestSuccess, nil
}

func normalizeJSON(raw json.RawMessage, fallback string) (string, error) {
	if len(raw) == 0 {
		return fallback, nil
	}

	var normalized json.RawMessage
	if err := json.Unmarshal(raw, &normalized); err != nil {
		return "", ErrInvalidJSONPayload
	}

	if len(normalized) == 0 {
		return fallback, nil
	}

	return string(normalized), nil
}

func (s *Service) validateAndMergeParadigmReferences(ctx context.Context, ownerID uuid.UUID, raw string, refs []paradigmreference.Reference) (string, error) {
	if len(refs) == 0 {
		// request_config is user-controlled too. Remove a nested field with the
		// same name so it cannot bypass the synchronous owner check on the
		// top-level request contract and surface only when the worker starts.
		payload := map[string]json.RawMessage{}
		if err := json.Unmarshal([]byte(raw), &payload); err != nil || payload == nil {
			return raw, nil
		}
		if _, exists := payload["paradigm_references"]; !exists {
			return raw, nil
		}
		delete(payload, "paradigm_references")
		encoded, err := json.Marshal(payload)
		if err != nil {
			return "", ErrInvalidJSONPayload
		}
		return string(encoded), nil
	}
	if s.paradigmReferenceResolver == nil {
		return "", errors.New("paradigm reference resolver is not configured")
	}
	if _, err := s.paradigmReferenceResolver.Resolve(ctx, ownerID, refs); err != nil {
		return "", err
	}

	payload := map[string]any{}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil || payload == nil {
		return "", ErrInvalidJSONPayload
	}
	payload["paradigm_references"] = refs
	encoded, err := json.Marshal(payload)
	if err != nil {
		return "", ErrInvalidJSONPayload
	}
	return string(encoded), nil
}

func mergeRevisionRequestConfig(raw string, artifactID uuid.UUID, comment string) (string, error) {
	payload := map[string]any{}
	trimmed := strings.TrimSpace(raw)
	if trimmed != "" {
		if err := json.Unmarshal([]byte(trimmed), &payload); err != nil {
			return "", ErrInvalidJSONPayload
		}
	}

	payload["parent_artifact_id"] = artifactID.String()
	payload["revision_requested_from"] = "artifact"
	if note := strings.TrimSpace(comment); note != "" {
		payload["revision_comment"] = note
	}

	encoded, err := json.Marshal(payload)
	if err != nil {
		return "", ErrInvalidJSONPayload
	}
	return string(encoded), nil
}

func (s *Service) resolveProviderDefaults(requestedProvider, requestedModel string) (string, string, error) {
	if s.runtimeConfig != nil {
		selection, err := s.runtimeConfig.ResolveGeneration(context.Background(), requestedProvider, requestedModel)
		if err != nil {
			return "", "", err
		}
		if !selection.Configured {
			return "", "", ErrGenerationProviderNotConfigured
		}
		return selection.Provider, selection.Model, nil
	}

	provider := s.cfg.ResolveProvider(requestedProvider)
	switch provider {
	case "deepseek", "rule-based":
	default:
		return "", "", ErrGenerationUnsupportedProvider
	}

	model := strings.TrimSpace(requestedModel)
	if model == "" {
		model = s.cfg.DefaultModelFor(provider)
	}

	return provider, model, nil
}

func defaultString(value, fallback string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return fallback
	}
	return trimmed
}

func nowUTC() time.Time {
	return time.Now().UTC()
}
