package artifact

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 手动重跑相关错误（task 202606121148-profile-card-unification）。
var (
	ErrRerunUnavailable = errors.New("artifact rerun orchestrator is unavailable")
	ErrRerunBadTrack    = errors.New("unknown artifact track")
	ErrRerunNoAnalysis  = errors.New("no analysis version available for rerun")
	ErrRerunInFlight    = errors.New("artifact track is already running or queued")
)

// TrackRerunner 是 pkg/artifact 编排器在 API 侧的最小接口，便于测试替身注入。
type TrackRerunner interface {
	RerunTrack(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (models.ArtifactRun, bool, error)
}

// WithOrchestrator 注入 pkg/artifact 编排器，启用手动重跑端点。
func (s *Service) WithOrchestrator(orch TrackRerunner) *Service {
	s.orchestrator = orch
	return s
}

func parseArtifactTrack(raw string) (models.ArtifactTrack, bool) {
	switch models.ArtifactTrack(strings.TrimSpace(strings.ToLower(raw))) {
	case models.ArtifactTrackEnrich:
		return models.ArtifactTrackEnrich, true
	case models.ArtifactTrackLexicon:
		return models.ArtifactTrackLexicon, true
	case models.ArtifactTrackProfile:
		return models.ArtifactTrackProfile, true
	case models.ArtifactTrackDiagram:
		return models.ArtifactTrackDiagram, true
	default:
		return "", false
	}
}

// latestAnalysisVersion 取项目最新成功代码分析版本。
func (s *Service) latestAnalysisVersion(projectID uuid.UUID) (string, error) {
	var job models.Job
	err := s.db.
		Where("project_id = ? AND status = ? AND job_type = ?", projectID, models.JobStatusSuccess, models.JobTypeCodeAnalysis).
		Order("completed_at DESC, created_at DESC").
		Limit(1).
		First(&job).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", nil
		}
		return "", err
	}
	return job.ID.String(), nil
}

// RerunTrack 手动重跑某一产物轨。owner 鉴权（项目可写者）；已在跑/排队时返回
// ErrRerunInFlight 而非重复入队。
func (s *Service) RerunTrack(ctx context.Context, projectID, userID uuid.UUID, trackRaw string) (*ArtifactTrackRunResponse, bool, error) {
	track, ok := parseArtifactTrack(trackRaw)
	if !ok {
		return nil, false, ErrRerunBadTrack
	}
	if s.orchestrator == nil {
		return nil, false, ErrRerunUnavailable
	}
	if _, err := s.findProjectForWrite(projectID, userID); err != nil {
		return nil, false, err
	}

	analysisVersion, err := s.latestAnalysisVersion(projectID)
	if err != nil {
		return nil, false, err
	}
	if analysisVersion == "" {
		return nil, false, ErrRerunNoAnalysis
	}

	// 冲突检测：同 (project, version, track) 已 pending/running 则拒绝重复入队。
	var existing models.ArtifactRun
	err = s.db.WithContext(ctx).
		Where("project_id = ? AND analysis_version = ? AND track = ?", projectID, analysisVersion, track).
		First(&existing).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, err
	}
	if err == nil {
		if existing.Status == models.ArtifactRunStatusPending || existing.Status == models.ArtifactRunStatusRunning {
			return nil, false, ErrRerunInFlight
		}
	}

	run, dispatched, err := s.orchestrator.RerunTrack(ctx, projectID, analysisVersion, track)
	if err != nil {
		return nil, false, err
	}
	resp := ToArtifactTrackRunResponse(&run)
	return &resp, dispatched, nil
}
