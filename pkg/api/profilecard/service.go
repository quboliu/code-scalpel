package profilecard

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/space"
)

var (
	ErrForbidden            = errors.New("forbidden")
	ErrNoSuccessfulAnalysis = errors.New("no successful analysis job")
	ErrUnavailable          = errors.New("profile card generator unavailable")
	ErrNotFound             = errors.New("not found")
	ErrActiveJob            = errors.New("profile card job already active")
)

type AgentRunner interface {
	RunSkill(ctx context.Context, projectID, userID uuid.UUID, skill *models.Skill, inputJSON string, options map[string]string) (uuid.UUID, error)
	CancelSession(sessionID uuid.UUID) error
}

type TriggerOptions struct {
	Force       bool
	Manual      bool
	TriggerKind string
	Languages   []string
}

type Service struct {
	db         *gorm.DB
	runner     AgentRunner
	maxTimeout time.Duration
}

func NewService(db *gorm.DB, runner AgentRunner, maxTimeout time.Duration) *Service {
	return &Service{db: db, runner: runner, maxTimeout: maxTimeout}
}

func (s *Service) TriggerAuto(ctx context.Context, projectID uuid.UUID) (*TriggerResponse, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return s.Trigger(ctx, projectID, project.OwnerID, TriggerOptions{
		Manual:      false,
		TriggerKind: models.SpaceProfileTriggerAuto,
		Languages:   []string{"zh", "en"},
	})
}

func (s *Service) Trigger(ctx context.Context, projectID, userID uuid.UUID, opts TriggerOptions) (*TriggerResponse, error) {
	if s.runner == nil {
		return nil, ErrUnavailable
	}
	if opts.TriggerKind == "" {
		if opts.Manual {
			opts.TriggerKind = models.SpaceProfileTriggerManual
		} else {
			opts.TriggerKind = models.SpaceProfileTriggerAuto
		}
	}
	if len(opts.Languages) == 0 {
		opts.Languages = []string{"zh", "en"}
	}

	project, err := s.loadProjectForWrite(ctx, projectID, userID, opts.Manual)
	if err != nil {
		return nil, err
	}
	latestJob, err := s.latestSuccessfulJob(ctx, projectID)
	if err != nil {
		return nil, err
	}
	skill, err := s.loadSkill(ctx)
	if err != nil {
		return nil, err
	}

	resp := &TriggerResponse{Message: "profile-card generation skipped"}
	for _, lang := range opts.Languages {
		locale := normalizeLocale(lang)
		item, err := s.prepareAttempt(ctx, project, latestJob, locale, opts)
		if err != nil {
			return nil, err
		}
		if item == nil {
			resp.Sessions = append(resp.Sessions, TriggeredSession{
				Language: locale,
				Status:   "skipped",
				Message:  "active or completed profile-card job already exists",
			})
			continue
		}

		sessionID, err := s.startAttempt(ctx, *item, project, latestJob, skill, locale, opts.TriggerKind)
		if err != nil {
			_ = s.failProfileJob(context.WithoutCancel(ctx), item.ID, nil, fmt.Sprintf("start profile-card session failed: %v", err))
			return nil, err
		}
		resp.Triggered = true
		resp.Message = "profile-card generation started"
		resp.Sessions = append(resp.Sessions, TriggeredSession{
			Language:     locale,
			ProfileJobID: item.ID.String(),
			SessionID:    sessionID.String(),
			Status:       "started",
		})
	}

	group, _ := s.getProfileGroup(ctx, projectID)
	resp.Status = profileStatusResponse(projectID, group)
	return resp, nil
}

func (s *Service) RecoverStale(ctx context.Context) error {
	staleAfter := s.staleAfter()
	now := time.Now().UTC()
	cutoff := now.Add(-staleAfter)

	var jobs []models.ProjectSpaceProfileJob
	if err := s.db.WithContext(ctx).
		Where("status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing}).
		Where("COALESCE(last_heartbeat_at, updated_at, started_at, created_at) < ?", cutoff).
		Limit(200).
		Find(&jobs).Error; err != nil {
		return err
	}
	for i := range jobs {
		job := jobs[i]
		if err := s.failProfileJob(ctx, job.ID, job.SessionID, "profile-card generation interrupted or timed out"); err != nil {
			slog.Warn("profile_card.stale_recover_failed", "profile_job_id", job.ID, "error", err)
			continue
		}
		slog.Warn("profile_card.stale_recovered",
			"profile_job_id", job.ID,
			"project_id", job.ProjectID,
			"source_job_id", job.SourceJobID,
			"locale", localeFromJob(job),
			"age", now.Sub(job.UpdatedAt).String(),
		)
	}

	var sessions []models.AgentSession
	if err := s.db.WithContext(ctx).
		Where("strategy = ? AND status IN ?", "project_profile_card", []models.AgentStatus{models.AgentStatusPending, models.AgentStatusRunning}).
		Where("updated_at < ?", cutoff).
		Where("id NOT IN (?)", s.db.WithContext(ctx).
			Model(&models.ProjectSpaceProfileJob{}).
			Select("session_id").
			Where("session_id IS NOT NULL").
			Where("status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing}).
			Where("COALESCE(last_heartbeat_at, updated_at, started_at, created_at) >= ?", cutoff),
		).
		Limit(200).
		Find(&sessions).Error; err != nil {
		return err
	}
	for i := range sessions {
		sess := sessions[i]
		_ = s.db.WithContext(ctx).Model(&models.AgentSession{}).
			Where("id = ?", sess.ID).
			Updates(map[string]any{
				"status":       models.AgentStatusFailed,
				"error_msg":    "profile-card generation interrupted or timed out",
				"completed_at": now,
			}).Error
	}
	return nil
}

func (s *Service) Cancel(ctx context.Context, projectID, userID, profileJobID uuid.UUID) error {
	project, err := s.loadProjectForWrite(ctx, projectID, userID, true)
	if err != nil {
		return err
	}
	var job models.ProjectSpaceProfileJob
	if err := s.db.WithContext(ctx).First(&job, "id = ? AND project_id = ?", profileJobID, project.ID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	if job.Status != models.SpaceProfileJobPending && job.Status != models.SpaceProfileJobProcessing {
		return nil
	}
	if job.SessionID != nil && s.runner != nil {
		_ = s.runner.CancelSession(*job.SessionID)
	}
	return s.failProfileJob(ctx, job.ID, job.SessionID, "canceled by user")
}

func (s *Service) prepareAttempt(ctx context.Context, project models.Project, latestJob models.Job, locale string, opts TriggerOptions) (*models.ProjectSpaceProfileJob, error) {
	now := time.Now().UTC()
	dedupeKey := profileDedupeKey(project.ID, latestJob.ID, locale)
	var created *models.ProjectSpaceProfileJob

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var active models.ProjectSpaceProfileJob
		activeErr := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("project_id = ? AND source_job_id = ? AND locale = ? AND status IN ?", project.ID, latestJob.ID, locale, []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing}).
			Order("created_at DESC").
			First(&active).Error
		if activeErr == nil {
			if !s.isJobStale(active, now) {
				created = nil
				return nil
			}
			if err := markProfileJobFailedTx(tx, active, "profile-card generation interrupted or timed out", now); err != nil {
				return err
			}
		} else if !errors.Is(activeErr, gorm.ErrRecordNotFound) {
			return activeErr
		}

		if !opts.Force && opts.Manual {
			var successCount int64
			if err := tx.Model(&models.ProjectSpaceProfileJob{}).
				Where("project_id = ? AND source_job_id = ? AND locale = ? AND status = ?", project.ID, latestJob.ID, locale, models.SpaceProfileJobSuccess).
				Count(&successCount).Error; err != nil {
				return err
			}
			if successCount > 0 {
				created = nil
				return nil
			}
		}

		var maxAttempt int
		if err := tx.Model(&models.ProjectSpaceProfileJob{}).
			Where("dedupe_key = ?", dedupeKey).
			Select("COALESCE(MAX(attempts), 0)").
			Scan(&maxAttempt).Error; err != nil {
			return err
		}

		job := models.ProjectSpaceProfileJob{
			ID:              uuid.New(),
			ProjectID:       project.ID,
			SourceJobID:     latestJob.ID,
			Locale:          locale,
			DedupeKey:       dedupeKey,
			IdempotencyKey:  fmt.Sprintf("%s:%d:%s", dedupeKey, maxAttempt+1, uuid.NewString()),
			Status:          models.SpaceProfileJobPending,
			TriggerKind:     opts.TriggerKind,
			LastPhase:       models.SpaceProfilePhaseQueued,
			Attempts:        maxAttempt + 1,
			LastHeartbeatAt: &now,
		}
		if err := tx.Create(&job).Error; err != nil {
			if isUniqueConflict(err) {
				created = nil
				return nil
			}
			return err
		}
		created = &job
		return nil
	})
	return created, err
}

func (s *Service) startAttempt(ctx context.Context, job models.ProjectSpaceProfileJob, project models.Project, latestJob models.Job, skill models.Skill, locale, triggerKind string) (uuid.UUID, error) {
	input, _ := json.Marshal(map[string]string{
		"source_job_id":   latestJob.ID.String(),
		"output_language": locale,
		"goal":            "Generate project profile-card.md for Space and Overview.",
		// 显式提供项目语言（防 LLM 误判，如 Rust mini-redis 被当成 Go 项目）。
		// output_language 是输出报告的自然语言（zh/en），project_language 是项目源码的编程语言。
		"project_language": project.Language,
		"project_name":     project.Name,
	})
	sessionID, err := s.runner.RunSkill(ctx, project.ID, project.OwnerID, &skill, string(input), map[string]string{
		"trigger":        "space_profile_" + triggerKind,
		"profile_job_id": job.ID.String(),
	})
	if err != nil {
		return uuid.Nil, err
	}
	now := time.Now().UTC()
	if err := s.db.WithContext(ctx).Model(&models.ProjectSpaceProfileJob{}).
		Where("id = ?", job.ID).
		Updates(map[string]any{
			"status":            models.SpaceProfileJobProcessing,
			"session_id":        sessionID,
			"last_phase":        models.SpaceProfilePhaseTools,
			"started_at":        now,
			"last_heartbeat_at": now,
		}).Error; err != nil {
		return uuid.Nil, err
	}
	if err := s.markProfileGenerating(ctx, project.ID, latestJob, sessionID); err != nil {
		return uuid.Nil, err
	}
	slog.Info("profile_card.started",
		"profile_job_id", job.ID,
		"project_id", project.ID,
		"source_job_id", latestJob.ID,
		"session_id", sessionID,
		"locale", locale,
		"trigger_kind", triggerKind,
		"attempts", job.Attempts,
	)
	return sessionID, nil
}

func (s *Service) loadProjectForWrite(ctx context.Context, projectID, userID uuid.UUID, manual bool) (models.Project, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return project, ErrNotFound
		}
		return project, err
	}
	if manual && project.OwnerID != userID {
		return project, ErrForbidden
	}
	return project, nil
}

func (s *Service) latestSuccessfulJob(ctx context.Context, projectID uuid.UUID) (models.Job, error) {
	var latestJob models.Job
	if err := s.db.WithContext(ctx).
		Where("project_id = ? AND status = ?", projectID, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST, created_at DESC").
		First(&latestJob).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return latestJob, ErrNoSuccessfulAnalysis
		}
		return latestJob, err
	}
	return latestJob, nil
}

func (s *Service) loadSkill(ctx context.Context) (models.Skill, error) {
	var skill models.Skill
	if err := s.db.WithContext(ctx).
		Where("slug = ? AND status = ?", "project_profile_card", models.SkillStatusActive).
		First(&skill).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return skill, ErrUnavailable
		}
		return skill, err
	}
	return skill, nil
}

func (s *Service) getProfileGroup(ctx context.Context, projectID uuid.UUID) (*models.ProjectSpaceProfileGroup, error) {
	var group models.ProjectSpaceProfileGroup
	if err := s.db.WithContext(ctx).First(&group, "project_id = ? AND profile_role = ?", projectID, models.SpaceProfileRoleProject).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &group, nil
}

func (s *Service) markProfileGenerating(ctx context.Context, projectID uuid.UUID, latestJob models.Job, sessionID uuid.UUID) error {
	now := time.Now().UTC()
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var group models.ProjectSpaceProfileGroup
		err := tx.Where("project_id = ? AND profile_role = ?", projectID, models.SpaceProfileRoleProject).First(&group).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			group = models.ProjectSpaceProfileGroup{
				ID:                uuid.New(),
				ProjectID:         projectID,
				ProfileRole:       models.SpaceProfileRoleProject,
				Status:            models.SpaceProfileStatusGenerating,
				TranslationStatus: models.SpaceTranslationMissing,
				LatestSessionID:   &sessionID,
				LatestSourceJobID: &latestJob.ID,
				LatestCommitHash:  latestJob.CommitHash,
				CreatedAt:         now,
				UpdatedAt:         now,
			}
			return tx.Create(&group).Error
		}
		if err != nil {
			return err
		}
		return tx.Model(&models.ProjectSpaceProfileGroup{}).Where("id = ?", group.ID).Updates(map[string]any{
			"status":               models.SpaceProfileStatusGenerating,
			"translation_status":   models.SpaceTranslationMissing,
			"latest_session_id":    sessionID,
			"latest_source_job_id": latestJob.ID,
			"latest_commit_hash":   latestJob.CommitHash,
			"error_message":        "",
			"updated_at":           now,
		}).Error
	})
}

func (s *Service) failProfileJob(ctx context.Context, profileJobID uuid.UUID, sessionID *uuid.UUID, errMsg string) error {
	now := time.Now().UTC()
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var job models.ProjectSpaceProfileJob
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&job, "id = ?", profileJobID).Error; err != nil {
			return err
		}
		if err := markProfileJobFailedTx(tx, job, errMsg, now); err != nil {
			return err
		}
		sid := sessionID
		if sid == nil {
			sid = job.SessionID
		}
		if sid != nil {
			if err := tx.Model(&models.AgentSession{}).
				Where("id = ? AND status IN ?", *sid, []models.AgentStatus{models.AgentStatusPending, models.AgentStatusRunning}).
				Updates(map[string]any{
					"status":       models.AgentStatusFailed,
					"error_msg":    errMsg,
					"completed_at": now,
				}).Error; err != nil {
				return err
			}
		}
		return markProfileGroupFailedTx(tx, job.ProjectID, errMsg, now)
	})
}

func markProfileJobFailedTx(tx *gorm.DB, job models.ProjectSpaceProfileJob, errMsg string, now time.Time) error {
	return tx.Model(&models.ProjectSpaceProfileJob{}).Where("id = ?", job.ID).Updates(map[string]any{
		"status":            models.SpaceProfileJobFailed,
		"last_phase":        models.SpaceProfilePhaseFailed,
		"last_error":        errMsg,
		"completed_at":      now,
		"last_heartbeat_at": now,
	}).Error
}

func markProfileGroupFailedTx(tx *gorm.DB, projectID uuid.UUID, errMsg string, now time.Time) error {
	var group models.ProjectSpaceProfileGroup
	if err := tx.Where("project_id = ? AND profile_role = ?", projectID, models.SpaceProfileRoleProject).First(&group).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		return err
	}
	status := models.SpaceProfileStatusFailed
	if group.ZhItemID != nil || group.EnItemID != nil {
		status = models.SpaceProfileStatusReady
	}
	return tx.Model(&models.ProjectSpaceProfileGroup{}).Where("id = ?", group.ID).Updates(map[string]any{
		"status":        status,
		"error_message": errMsg,
		"updated_at":    now,
	}).Error
}

func (s *Service) isJobStale(job models.ProjectSpaceProfileJob, now time.Time) bool {
	last := job.UpdatedAt
	if job.StartedAt != nil && job.StartedAt.After(last) {
		last = *job.StartedAt
	}
	if job.LastHeartbeatAt != nil && job.LastHeartbeatAt.After(last) {
		last = *job.LastHeartbeatAt
	}
	return now.Sub(last) > s.staleAfter()
}

func (s *Service) staleAfter() time.Duration {
	if s.maxTimeout <= 0 {
		return 6 * time.Minute
	}
	return s.maxTimeout + time.Minute
}

func normalizeLocale(locale string) string {
	locale = strings.ToLower(strings.TrimSpace(locale))
	if locale == "en" || locale == "en-us" {
		return "en"
	}
	return "zh"
}

func profileDedupeKey(projectID, sourceJobID uuid.UUID, locale string) string {
	return fmt.Sprintf("%s:%s:%s", projectID, sourceJobID, normalizeLocale(locale))
}

func localeFromJob(job models.ProjectSpaceProfileJob) string {
	if job.Locale != "" {
		return normalizeLocale(job.Locale)
	}
	parts := strings.Split(job.IdempotencyKey, ":")
	if len(parts) >= 3 {
		return normalizeLocale(parts[2])
	}
	return ""
}

func isUniqueConflict(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "duplicate key") || strings.Contains(msg, "unique constraint")
}

func profileStatusResponse(projectID uuid.UUID, group *models.ProjectSpaceProfileGroup) space.SpaceProfileStatusResponse {
	if group == nil {
		return space.SpaceProfileStatusResponse{
			ProjectID:         projectID.String(),
			Status:            models.SpaceProfileStatusMissing,
			TranslationStatus: models.SpaceTranslationMissing,
		}
	}
	var groupID, zhItem, enItem, zhRev, enRev, sessionID, sourceJobID *string
	groupID = strPtr(group.ID)
	zhItem = uuidPtrString(group.ZhItemID)
	enItem = uuidPtrString(group.EnItemID)
	zhRev = uuidPtrString(group.ZhRevisionID)
	enRev = uuidPtrString(group.EnRevisionID)
	sessionID = uuidPtrString(group.LatestSessionID)
	sourceJobID = uuidPtrString(group.LatestSourceJobID)
	var generatedAt *string
	if group.GeneratedAt != nil {
		s := group.GeneratedAt.UTC().Format(time.RFC3339)
		generatedAt = &s
	}
	return space.SpaceProfileStatusResponse{
		ProjectID:         projectID.String(),
		ProfileGroupID:    groupID,
		Status:            group.Status,
		TranslationStatus: group.TranslationStatus,
		ZhItemID:          zhItem,
		EnItemID:          enItem,
		ZhRevisionID:      zhRev,
		EnRevisionID:      enRev,
		LatestSessionID:   sessionID,
		LatestSourceJobID: sourceJobID,
		LatestCommitHash:  group.LatestCommitHash,
		ErrorMessage:      group.ErrorMessage,
		GeneratedAt:       generatedAt,
	}
}

func strPtr(id uuid.UUID) *string {
	s := id.String()
	return &s
}

func uuidPtrString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}
