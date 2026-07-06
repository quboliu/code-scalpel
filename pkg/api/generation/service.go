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
	db            *gorm.DB
	cfg           config.GenerationConfig
	runtimeConfig *runtimeconfig.Store
}

// NewService creates a new generation service.
func NewService(db *gorm.DB, cfg config.GenerationConfig) *Service {
	return &Service{db: db, cfg: cfg}
}

// WithRuntimeConfig makes new generation runs default to the active runtime config.
func (s *Service) WithRuntimeConfig(store *runtimeconfig.Store) *Service {
	s.runtimeConfig = store
	return s
}

// CreateRun creates a new generation run.
func (s *Service) CreateRun(projectID, userID uuid.UUID, req CreateGenerationRunRequest) (*models.GenerationRun, error) {
	project, err := s.findProjectForWrite(projectID, userID)
	if err != nil {
		return nil, err
	}

	diagramSetID, err := uuid.Parse(strings.TrimSpace(req.DiagramSetID))
	if err != nil {
		return nil, ErrGenerationDiagramSetNotFound
	}
	diagramSet, err := s.findVisibleDiagramSet(diagramSetID, userID)
	if err != nil {
		return nil, err
	}

	versionID, err := uuid.Parse(strings.TrimSpace(req.DiagramSetVersionID))
	if err != nil {
		return nil, ErrGenerationDiagramSetVersionNotFound
	}
	version, err := s.findDiagramSetVersion(versionID)
	if err != nil {
		return nil, err
	}
	if version.DiagramSetID != diagramSet.ID {
		return nil, ErrGenerationDiagramSetVersionMismatch
	}

	// D3 reference documents (0~5)
	refDocIDsJSON, err := s.validateAndSerializeReferenceDocumentIDs(req.ReferenceDocumentIDs)
	if err != nil {
		return nil, err
	}

	sourceJob, err := s.resolveSourceJob(project.ID, req.SourceJobID)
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

	if err := s.db.Create(&run).Error; err != nil {
		return nil, err
	}

	return s.getRunWithRelations(run.ID)
}

// ListRuns lists generation runs for a project.
func (s *Service) ListRuns(projectID, userID uuid.UUID) ([]models.GenerationRun, error) {
	project, err := s.findProjectForRead(projectID, userID)
	if err != nil {
		return nil, err
	}

	var runs []models.GenerationRun
	if err := s.db.
		Preload("DiagramSet").
		Preload("DiagramSetVersion").
		Preload("SourceJob").
		Where("project_id = ?", project.ID).
		Order("created_at DESC").
		Find(&runs).Error; err != nil {
		return nil, err
	}

	return runs, nil
}

// GetRun retrieves one generation run by ID.
func (s *Service) GetRun(runID, userID uuid.UUID) (*models.GenerationRun, error) {
	run, err := s.getRunWithRelations(runID)
	if err != nil {
		return nil, err
	}

	project, err := s.findProjectForRead(run.ProjectID, userID)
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
	run, err := s.getRunWithRelations(runID)
	if err != nil {
		return nil, err
	}

	if _, err := s.findProjectForWrite(run.ProjectID, userID); err != nil {
		if errors.Is(err, ErrGenerationProjectNotFound) {
			return nil, ErrGenerationRunNotFound
		}
		return nil, err
	}

	if run.Status != "pending" && run.Status != "running" {
		return nil, ErrGenerationRunNotCancellable
	}

	now := nowUTC()
	result := s.db.Model(&models.GenerationRun{}).
		Where("id = ? AND status IN ?", run.ID, []string{"pending", "running"}).
		Updates(map[string]any{
			"status":        "canceled",
			"completed_at":  &now,
			"error_message": "",
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrGenerationRunNotCancellable
	}

	return s.getRunWithRelations(run.ID)
}

// RetryRun clones a completed generation run into a fresh pending run.
func (s *Service) RetryRun(runID, userID uuid.UUID) (*models.GenerationRun, error) {
	run, err := s.getRunWithRelations(runID)
	if err != nil {
		return nil, err
	}

	project, err := s.findProjectForWrite(run.ProjectID, userID)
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

	diagramSet, err := s.findVisibleDiagramSet(run.DiagramSetID, userID)
	if err != nil {
		return nil, err
	}

	version, err := s.findDiagramSetVersion(run.DiagramSetVersionID)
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
	sourceJob, err := s.resolveSourceJob(project.ID, &sourceJobID)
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

	if err := s.db.Create(&cloned).Error; err != nil {
		return nil, err
	}

	return s.getRunWithRelations(cloned.ID)
}

// CreateRevisionRunFromArtifact clones an artifact's source run into a new pending revision run.
func (s *Service) CreateRevisionRunFromArtifact(artifactID, userID uuid.UUID, comment string) (*models.GenerationRun, error) {
	var artifact models.GenerationArtifact
	if err := s.db.First(&artifact, "id = ?", artifactID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationArtifactNotFound
		}
		return nil, err
	}

	project, err := s.findProjectForWrite(artifact.ProjectID, userID)
	if err != nil {
		if errors.Is(err, ErrGenerationProjectNotFound) {
			return nil, ErrGenerationArtifactNotFound
		}
		return nil, err
	}

	run, err := s.getRunWithRelations(artifact.GenerationRunID)
	if err != nil {
		if errors.Is(err, ErrGenerationRunNotFound) {
			return nil, ErrGenerationArtifactNotFound
		}
		return nil, err
	}

	diagramSet, err := s.findVisibleDiagramSet(run.DiagramSetID, userID)
	if err != nil {
		return nil, err
	}

	version, err := s.findDiagramSetVersion(run.DiagramSetVersionID)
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
	sourceJob, err := s.resolveSourceJob(project.ID, &sourceJobID)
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

	if err := s.db.Create(&cloned).Error; err != nil {
		return nil, err
	}

	return s.getRunWithRelations(cloned.ID)
}

func (s *Service) getRunWithRelations(runID uuid.UUID) (*models.GenerationRun, error) {
	var run models.GenerationRun
	if err := s.db.
		Preload("DiagramSet").
		Preload("DiagramSetVersion").
		Preload("SourceJob").
		First(&run, "id = ?", runID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationRunNotFound
		}
		return nil, err
	}

	return &run, nil
}

func (s *Service) findProjectForWrite(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationProjectNotFound
		}
		return nil, err
	}
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrGenerationNotAuthorized
	}
	return &project, nil
}

func (s *Service) findProjectForRead(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationProjectNotFound
		}
		return nil, err
	}
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrGenerationNotAuthorized
	}
	return &project, nil
}

// findVisibleDiagramSet returns a DiagramSet visible to the given user. Builtin
// sets are visible to everyone; user-owned sets are visible only to the owner.
//
// task 202605191058: replaces findVisibleTemplate. DiagramSet has no
// "visibility" column (legacy templates did) — visibility is derived from
// SourceKind (builtin = visible to all) + OwnerID.
func (s *Service) findVisibleDiagramSet(diagramSetID, userID uuid.UUID) (*models.DiagramSet, error) {
	var ds models.DiagramSet
	if err := s.db.First(&ds, "id = ?", diagramSetID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationDiagramSetNotFound
		}
		return nil, err
	}
	if ds.SourceKind == models.DiagramSourceBuiltin {
		return &ds, nil
	}
	if authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(ds.OwnerID)) {
		return &ds, nil
	}
	return nil, ErrGenerationDiagramSetNotFound
}

func (s *Service) findDiagramSetVersion(versionID uuid.UUID) (*models.DiagramSetVersion, error) {
	var version models.DiagramSetVersion
	if err := s.db.First(&version, "id = ?", versionID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationDiagramSetVersionNotFound
		}
		return nil, err
	}
	return &version, nil
}

// validateAndSerializeReferenceDocumentIDs verifies each id exists and returns
// a jsonb-ready string array. Returns "[]" for empty input.
//
// task 202605191058 D3: documents are attached as supplementary prompt context.
func (s *Service) validateAndSerializeReferenceDocumentIDs(rawIDs []string) (string, error) {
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
	var count int64
	if err := s.db.Model(&models.Document{}).Where("id IN ?", parsed).Count(&count).Error; err != nil {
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

func (s *Service) resolveSourceJob(projectID uuid.UUID, rawSourceJobID *string) (*models.Job, error) {
	if rawSourceJobID != nil && strings.TrimSpace(*rawSourceJobID) != "" {
		sourceJobID, err := uuid.Parse(strings.TrimSpace(*rawSourceJobID))
		if err != nil {
			return nil, ErrGenerationSourceJobNotFound
		}

		var job models.Job
		if err := s.db.First(&job, "id = ? AND project_id = ?", sourceJobID, projectID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrGenerationSourceJobNotFound
			}
			return nil, err
		}
		if job.Status != models.JobStatusSuccess {
			return nil, ErrGenerationSourceJobNotSuccessful
		}
		return &job, nil
	}

	var latestSuccess models.Job
	if err := s.db.
		Where("project_id = ? AND status = ?", projectID, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST, created_at DESC").
		First(&latestSuccess).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrGenerationSourceJobRequired
		}
		return nil, err
	}
	return &latestSuccess, nil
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
