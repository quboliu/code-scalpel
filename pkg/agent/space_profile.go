package agent

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const projectProfileCardSkillSlug = "project_profile_card"

func (e *Engine) persistProjectProfileCard(ctx context.Context, sessionID uuid.UUID, projectID string, report string) error {
	session, err := e.store.GetSession(sessionID)
	if err != nil {
		return err
	}
	if !utf8.ValidString(report) {
		return errors.New("profile card content is not valid utf-8")
	}
	pid, err := uuid.Parse(projectID)
	if err != nil {
		return err
	}

	locale := strings.ToLower(session.OutputLanguage)
	filePath := "profile-card.md"
	if locale == "en" || locale == "en-us" {
		locale = "en"
		filePath = "profile-card.en.md"
	} else {
		locale = "zh"
	}

	sum := sha256.Sum256([]byte(report))
	now := time.Now().UTC()

	return e.store.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var project models.Project
		if err := tx.First(&project, "id = ?", pid).Error; err != nil {
			return err
		}

		group, err := ensureProfileGroup(tx, pid)
		if err != nil {
			return err
		}

		item, err := ensureProfileItem(tx, project, session.UserID, group.ID, filePath, locale, now)
		if err != nil {
			return err
		}

		var maxVersion int
		if err := tx.Model(&models.ProjectSpaceRevision{}).
			Where("item_id = ?", item.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersion).Error; err != nil {
			return err
		}

		rev := models.ProjectSpaceRevision{
			ItemID:         item.ID,
			ProjectID:      pid,
			VersionNo:      maxVersion + 1,
			ContentText:    report,
			ContentMeta:    "{}",
			SizeBytes:      int64(len([]byte(report))),
			ChecksumSHA256: hex.EncodeToString(sum[:]),
			Encoding:       "utf-8",
			ChangeSummary:  "生成项目 Profile Card",
			CreatedBy:      session.UserID,
			CreatedAt:      now,
		}
		if err := tx.Create(&rev).Error; err != nil {
			return err
		}

		if err := tx.Model(&models.ProjectSpaceItem{}).Where("id = ?", item.ID).Updates(map[string]any{
			"current_revision_id": rev.ID,
			"updated_by":          session.UserID,
			"updated_at":          now,
			"source_session_id":   session.ID,
			"source_job_id":       session.SourceJobID,
		}).Error; err != nil {
			return err
		}

		updates := map[string]any{
			"status":               models.SpaceProfileStatusReady,
			"latest_session_id":    session.ID,
			"latest_source_job_id": session.SourceJobID,
			"error_message":        "",
			"generated_at":         now,
			"updated_at":           now,
		}
		if session.SourceJobID != nil {
			var job models.Job
			if err := tx.First(&job, "id = ?", *session.SourceJobID).Error; err == nil {
				updates["latest_commit_hash"] = job.CommitHash
			}
		}
		if locale == "en" {
			updates["en_item_id"] = item.ID
			updates["en_revision_id"] = rev.ID
		} else {
			updates["zh_item_id"] = item.ID
			updates["zh_revision_id"] = rev.ID
		}

		var refreshed models.ProjectSpaceProfileGroup
		if err := tx.First(&refreshed, "id = ?", group.ID).Error; err == nil {
			if locale == "en" {
				refreshed.EnItemID = &item.ID
			} else {
				refreshed.ZhItemID = &item.ID
			}
			if refreshed.ZhItemID != nil && refreshed.EnItemID != nil {
				updates["translation_status"] = models.SpaceTranslationFresh
			} else {
				updates["translation_status"] = models.SpaceTranslationMissing
			}
		}

		if err := tx.Model(&models.ProjectSpaceProfileGroup{}).Where("id = ?", group.ID).Updates(updates).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.ProjectSpaceProfileJob{}).
			Where("session_id = ?", session.ID).
			Updates(map[string]any{
				"status":            models.SpaceProfileJobSuccess,
				"last_phase":        models.SpaceProfilePhaseSuccess,
				"last_error":        "",
				"completed_at":      now,
				"last_heartbeat_at": now,
			}).Error; err != nil {
			return err
		}
		return nil
	})
}

func (e *Engine) markProjectProfileCardFailed(ctx context.Context, sessionID uuid.UUID, projectID string) error {
	session, err := e.store.GetSession(sessionID)
	if err != nil {
		return err
	}
	pid, err := uuid.Parse(projectID)
	if err != nil {
		return err
	}
	errMsg := session.ErrorMsg
	if errMsg == "" {
		errMsg = "profile-card generation failed"
	}

	return e.store.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now().UTC()
		if err := tx.Model(&models.ProjectSpaceProfileJob{}).
			Where("session_id = ?", session.ID).
			Updates(map[string]any{
				"status":            models.SpaceProfileJobFailed,
				"last_phase":        models.SpaceProfilePhaseFailed,
				"last_error":        errMsg,
				"completed_at":      now,
				"last_heartbeat_at": now,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&models.ProjectSpaceProfileGroup{}).
			Where("project_id = ? AND profile_role = ?", pid, models.SpaceProfileRoleProject).
			Updates(map[string]any{
				"status":        models.SpaceProfileStatusFailed,
				"error_message": errMsg,
				"updated_at":    now,
			}).Error
	})
}

func (e *Engine) markProjectProfileCardPhase(ctx context.Context, sessionID uuid.UUID, phase string) {
	now := time.Now().UTC()
	if err := e.store.db.WithContext(ctx).Model(&models.ProjectSpaceProfileJob{}).
		Where("session_id = ?", sessionID).
		Updates(map[string]any{
			"last_phase":        phase,
			"last_heartbeat_at": now,
		}).Error; err != nil {
		// Heartbeats are observability best-effort and must not fail the run.
		return
	}
}

func ensureProfileGroup(tx *gorm.DB, projectID uuid.UUID) (*models.ProjectSpaceProfileGroup, error) {
	var group models.ProjectSpaceProfileGroup
	err := tx.Where("project_id = ? AND profile_role = ?", projectID, models.SpaceProfileRoleProject).First(&group).Error
	if err == nil {
		return &group, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	group = models.ProjectSpaceProfileGroup{
		ProjectID:         projectID,
		ProfileRole:       models.SpaceProfileRoleProject,
		Status:            models.SpaceProfileStatusGenerating,
		TranslationStatus: models.SpaceTranslationMissing,
	}
	if err := tx.Create(&group).Error; err != nil {
		return nil, err
	}
	return &group, nil
}

func ensureProfileItem(tx *gorm.DB, project models.Project, userID, groupID uuid.UUID, filePath, locale string, now time.Time) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	err := tx.Where("project_id = ? AND path = ?", project.ID, filePath).First(&item).Error
	if err == nil {
		return &item, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	item = models.ProjectSpaceItem{
		ProjectID:      project.ID,
		OwnerID:        project.OwnerID,
		Path:           filePath,
		Name:           filepath.Base(filePath),
		ItemType:       models.SpaceItemTypeFile,
		FileKind:       models.SpaceFileKindMarkdown,
		MimeType:       "text/markdown; charset=utf-8",
		Extension:      ".md",
		StorageBackend: models.SpaceStorageInline,
		SourceKind:     models.SpaceSourceGenerated,
		ProfileRole:    models.SpaceProfileRoleProject,
		ProfileGroupID: &groupID,
		Locale:         locale,
		Visibility:     models.SpaceVisibilityProject,
		Metadata:       "{}",
		CreatedBy:      userID,
		UpdatedBy:      userID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := tx.Create(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}
