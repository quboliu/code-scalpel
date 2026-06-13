package artifact

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	graphapi "github.com/quboliu/code-scalpel/backend/pkg/api/graph"
)

const (
	productStatusMissing    = "missing"
	productStatusGenerating = "generating"
	productStatusSuccess    = "success"
	productStatusFailed     = "failed"
)

type GraphLayoutStatusProvider interface {
	GetLayoutCommunities(ctx context.Context, projectID, userID uuid.UUID) (*graphapi.LayoutCommunitiesResponse, error)
}

func (s *Service) WithGraphLayoutStatusProvider(provider GraphLayoutStatusProvider) *Service {
	s.layoutStatusProvider = provider
	return s
}

func (s *Service) GetProductStatus(ctx context.Context, projectID, userID uuid.UUID) (*ArtifactProductStatusResponse, error) {
	project, err := s.findProjectForRead(projectID, userID)
	if err != nil {
		return nil, err
	}

	latestAnalysis, analysisRun, err := s.latestCodeAnalysisJob(ctx, project.ID)
	if err != nil {
		return nil, err
	}
	runs, err := s.latestRunsByTrack(ctx, project.ID)
	if err != nil {
		return nil, err
	}

	items := []ArtifactProductStatusItemResponse{
		s.knowledgeGraphStatus(ctx, project.ID, userID, latestAnalysis, analysisRun, runs[models.ArtifactTrackEnrich]),
		s.trackProductStatus("profile", "Profile Card", models.ArtifactTrackProfile, runs[models.ArtifactTrackProfile]),
		s.trackProductStatus("lexicon", "术语册", models.ArtifactTrackLexicon, runs[models.ArtifactTrackLexicon]),
		s.trackProductStatus("diagram", "架构图", models.ArtifactTrackDiagram, runs[models.ArtifactTrackDiagram]),
	}

	updatedAt := time.Now().UTC()
	for i := range items {
		if items[i].UpdatedAt != nil && items[i].UpdatedAt.After(updatedAt) {
			updatedAt = *items[i].UpdatedAt
		}
	}

	return &ArtifactProductStatusResponse{
		ProjectID: project.ID.String(),
		Items:     items,
		UpdatedAt: updatedAt,
	}, nil
}

func (s *Service) latestCodeAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, *models.AnalysisRun, error) {
	var job models.Job
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ?", projectID, models.JobTypeCodeAnalysis).
		Order("created_at DESC, updated_at DESC").
		Limit(1).
		First(&job).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, nil
		}
		return nil, nil, err
	}

	var run models.AnalysisRun
	err = s.db.WithContext(ctx).Where("job_id = ?", job.ID).First(&run).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &job, nil, nil
		}
		return nil, nil, err
	}
	return &job, &run, nil
}

func (s *Service) latestRunsByTrack(ctx context.Context, projectID uuid.UUID) (map[models.ArtifactTrack]*models.ArtifactRun, error) {
	var runs []models.ArtifactRun
	if err := s.db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("created_at DESC, updated_at DESC").
		Find(&runs).Error; err != nil {
		return nil, err
	}
	byTrack := make(map[models.ArtifactTrack]*models.ArtifactRun)
	for i := range runs {
		run := &runs[i]
		if _, exists := byTrack[run.Track]; exists {
			continue
		}
		byTrack[run.Track] = run
	}
	return byTrack, nil
}

func (s *Service) knowledgeGraphStatus(
	ctx context.Context,
	projectID, userID uuid.UUID,
	analysisJob *models.Job,
	analysisRun *models.AnalysisRun,
	enrichRun *models.ArtifactRun,
) ArtifactProductStatusItemResponse {
	item := ArtifactProductStatusItemResponse{
		Key:         "knowledge_graph",
		Label:       "知识图谱",
		Status:      productStatusMissing,
		StatusLabel: productStatusLabel(productStatusMissing),
		Detail:      "尚未完成源码分析",
		CanRerun:    false,
	}
	if analysisJob == nil {
		return item
	}

	item.AnalysisJobID = analysisJob.ID.String()
	item.AnalysisVersion = analysisJob.ID.String()
	item.UpdatedAt = &analysisJob.UpdatedAt

	if analysisJob.ErrorMessage != "" {
		item.ErrorMessage = analysisJob.ErrorMessage
	}
	switch analysisJob.Status {
	case models.JobStatusFailed, models.JobStatusTimeout:
		item.Status = productStatusFailed
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "最近一次源码分析失败"
		item.CanRerun = false
		appendEnrichFailure(&item, enrichRun)
		return item
	case models.JobStatusPending, models.JobStatusProcessing:
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "源码分析正在进行"
		item.CanRerun = false
		appendEnrichFailure(&item, enrichRun)
		return item
	case models.JobStatusSuccess:
		// Continue below.
	default:
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "源码分析状态待确认"
		appendEnrichFailure(&item, enrichRun)
		return item
	}

	if analysisRun != nil {
		if analysisRun.UpdatedAt.After(*item.UpdatedAt) {
			item.UpdatedAt = &analysisRun.UpdatedAt
		}
		if analysisRun.ErrorMessage != "" {
			item.ErrorMessage = analysisRun.ErrorMessage
		}
		switch analysisRun.GraphWriteStatus {
		case models.AnalysisRunGraphWriteStatusFailed:
			item.Status = productStatusFailed
			item.StatusLabel = productStatusLabel(item.Status)
			item.Detail = "图谱写入失败"
			item.CanRerun = false
			appendEnrichFailure(&item, enrichRun)
			return item
		case models.AnalysisRunGraphWriteStatusPending, models.AnalysisRunGraphWriteStatusInProgress:
			item.Status = productStatusGenerating
			item.StatusLabel = productStatusLabel(item.Status)
			item.Detail = "图谱写入正在进行"
			item.CanRerun = false
			appendEnrichFailure(&item, enrichRun)
			return item
		}
	}

	item.CanRerun = true

	// 手动布局重建（layout_rebuild job）进行中时报告 generating：手动重建不改变
	// analysis 版本，单靠 graph/layout 版本对比无法体现进度，故据 in-flight job 判断，
	// 前端凭此打开/关闭轮询（pending/processing → generating，完成后回落版本对比结果）。
	if running, err := s.hasInflightLayoutRebuild(ctx, projectID); err == nil && running {
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "知识图谱布局重建进行中"
		item.CanRerun = false
		appendEnrichFailure(&item, enrichRun)
		return item
	}

	if analysisJob.CompletedAt == nil {
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "源码分析已成功，等待图谱版本生成"
		appendEnrichFailure(&item, enrichRun)
		return item
	}

	if s.layoutStatusProvider == nil {
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "源码分析已成功，布局状态暂不可用"
		appendEnrichFailure(&item, enrichRun)
		return item
	}

	layout, err := s.layoutStatusProvider.GetLayoutCommunities(ctx, projectID, userID)
	if err != nil {
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "源码分析已成功，布局状态读取中"
		item.ErrorMessage = err.Error()
		appendEnrichFailure(&item, enrichRun)
		return item
	}

	item.GraphVersion = layout.GraphVersion
	item.LayoutVersion = layout.LayoutVersion
	if item.GraphVersion != "" && item.GraphVersion == item.LayoutVersion {
		item.Status = productStatusSuccess
		item.StatusLabel = productStatusLabel(item.Status)
		item.Detail = "分析与布局已完成"
	} else {
		item.Status = productStatusGenerating
		item.StatusLabel = productStatusLabel(item.Status)
		if item.LayoutVersion == "" {
			item.Detail = "分析已完成，布局正在生成"
		} else {
			item.Detail = fmt.Sprintf("布局版本落后：%s / %s", item.LayoutVersion, item.GraphVersion)
		}
	}
	appendEnrichFailure(&item, enrichRun)
	return item
}

// hasInflightLayoutRebuild 判断该项目是否有 pending/processing 的 layout_rebuild job。
func (s *Service) hasInflightLayoutRebuild(ctx context.Context, projectID uuid.UUID) (bool, error) {
	var count int64
	err := s.db.WithContext(ctx).Model(&models.Job{}).
		Where("project_id = ? AND job_type = ? AND status IN ?",
			projectID, models.JobTypeLayoutRebuild,
			[]models.JobStatus{models.JobStatusPending, models.JobStatusProcessing}).
		Count(&count).Error
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

func appendEnrichFailure(item *ArtifactProductStatusItemResponse, enrichRun *models.ArtifactRun) {
	if enrichRun == nil || enrichRun.Status != models.ArtifactRunStatusFailed || enrichRun.ErrorMessage == "" {
		return
	}
	if item.Detail == "" {
		item.Detail = "语义增强失败：" + enrichRun.ErrorMessage
		return
	}
	item.Detail += "；语义增强失败：" + enrichRun.ErrorMessage
}

func (s *Service) trackProductStatus(key, label string, track models.ArtifactTrack, run *models.ArtifactRun) ArtifactProductStatusItemResponse {
	item := ArtifactProductStatusItemResponse{
		Key:         key,
		Label:       label,
		Track:       string(track),
		Status:      productStatusMissing,
		StatusLabel: productStatusLabel(productStatusMissing),
		Detail:      "尚未生成",
		CanRerun:    true,
	}
	if run == nil {
		return item
	}

	resp := ToArtifactTrackRunResponse(run)
	item.Run = &resp
	item.RunStatus = string(run.Status)
	item.AnalysisVersion = run.AnalysisVersion
	item.UpdatedAt = &run.UpdatedAt
	item.ErrorMessage = run.ErrorMessage

	switch run.Status {
	case models.ArtifactRunStatusSucceeded:
		item.Status = productStatusSuccess
		item.Detail = "已生成"
		item.CanRerun = true
	case models.ArtifactRunStatusPending, models.ArtifactRunStatusRunning:
		item.Status = productStatusGenerating
		item.Detail = "正在生成"
		item.CanRerun = false
	case models.ArtifactRunStatusFailed:
		item.Status = productStatusFailed
		item.Detail = "生成失败"
		item.CanRerun = true
	case models.ArtifactRunStatusSkipped:
		item.Status = productStatusMissing
		item.Detail = "本次未生成"
		item.CanRerun = true
	default:
		item.Status = productStatusGenerating
		item.Detail = "状态待确认"
		item.CanRerun = true
	}
	item.StatusLabel = productStatusLabel(item.Status)
	return item
}

func productStatusLabel(status string) string {
	switch status {
	case productStatusSuccess:
		return "已完成"
	case productStatusGenerating:
		return "生成中"
	case productStatusFailed:
		return "失败"
	default:
		return "未生成"
	}
}
