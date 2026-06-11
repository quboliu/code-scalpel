package artifact

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const (
	WorkerLanguage = "generation"
	defaultLimit   = 500
)

var AllTracks = []models.ArtifactTrack{
	models.ArtifactTrackEnrich,
	models.ArtifactTrackLexicon,
	models.ArtifactTrackReadme,
	models.ArtifactTrackDiagram,
}

type DispatchResult struct {
	Runs       map[models.ArtifactTrack]models.ArtifactRun
	Dispatched map[models.ArtifactTrack]bool
}

type JobPayload struct {
	ArtifactRunID   uuid.UUID            `json:"artifact_run_id"`
	ProjectID       uuid.UUID            `json:"project_id"`
	AnalysisVersion string               `json:"analysis_version"`
	Track           models.ArtifactTrack `json:"track"`
}

type HandlerResult struct {
	Status           models.ArtifactRunStatus
	SpaceItemID      *uuid.UUID
	LexiconTermCount int
	Meta             map[string]any
}

type Handler interface {
	Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error)
}

type HandlerFunc func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error)

func (f HandlerFunc) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	return f(ctx, run)
}

type DispatchNotifier interface {
	NotifyJobReady(ctx context.Context, language string)
}

func jobTypeForTrack(track models.ArtifactTrack) (models.JobType, error) {
	switch track {
	case models.ArtifactTrackEnrich:
		return models.JobTypeArtifactEnrich, nil
	case models.ArtifactTrackLexicon:
		return models.JobTypeArtifactLexicon, nil
	case models.ArtifactTrackReadme:
		return models.JobTypeArtifactReadme, nil
	case models.ArtifactTrackDiagram:
		return models.JobTypeArtifactDiagram, nil
	default:
		return "", fmt.Errorf("unknown artifact track %q", track)
	}
}

func trackForJobType(jobType models.JobType) (models.ArtifactTrack, error) {
	switch jobType {
	case models.JobTypeArtifactEnrich:
		return models.ArtifactTrackEnrich, nil
	case models.JobTypeArtifactLexicon:
		return models.ArtifactTrackLexicon, nil
	case models.JobTypeArtifactReadme:
		return models.ArtifactTrackReadme, nil
	case models.JobTypeArtifactDiagram:
		return models.ArtifactTrackDiagram, nil
	default:
		return "", fmt.Errorf("unsupported artifact job type %q", jobType)
	}
}

func marshalJSON(value any) (string, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

func truncateError(err error) string {
	if err == nil {
		return ""
	}
	msg := strings.TrimSpace(err.Error())
	if len([]rune(msg)) <= 1000 {
		return msg
	}
	runes := []rune(msg)
	return string(runes[:1000])
}

func utcNowPtr() *time.Time {
	now := time.Now().UTC()
	return &now
}

type EmbeddingGraph interface {
	EnsureVectorIndex(ctx context.Context, dimensions int) error
	ListEmbeddingCandidates(ctx context.Context, projectID string, afterID string, limit int) ([]EmbeddingCandidate, error)
	WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error
}

type EmbeddingCandidate struct {
	ID   string
	Text string
}

type EmbeddingProvider interface {
	Name() string
	Available() bool
	Embed(ctx context.Context, texts []string) ([][]float32, error)
	Dimensions() int
}

type LexiconEngine interface {
	Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error)
}

type LexiconBuildResult struct {
	TermCount      int
	CandidateCount int
	BucketCount    int
	Provider       string
}

type lexiconEngineFunc func(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error)

func (f lexiconEngineFunc) Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error) {
	return f(ctx, projectID, analysisVersion)
}

func AdaptGenerationEmbeddingProvider(provider generation.EmbeddingProvider) EmbeddingProvider {
	return provider
}

func ensureDB(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("artifact database is not configured")
	}
	return nil
}
