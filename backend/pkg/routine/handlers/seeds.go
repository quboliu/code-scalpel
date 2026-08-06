package handlers

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func EnsureSystemSeeds(ctx context.Context, db *gorm.DB, ownerID uuid.UUID) error {
	if db == nil {
		return fmt.Errorf("routine system seeds: db not wired")
	}
	if ownerID == uuid.Nil {
		return fmt.Errorf("routine system seeds: owner_id is required")
	}
	specs := []struct {
		Name        string
		Description string
		HandlerKey  string
		Params      string
	}{
		{
			Name:        "系统预制：术语册刷新",
			Description: "对指定或全部已分析项目重派 lexicon 产物轨，默认停用，需人工启用或 fork 后启用。",
			HandlerKey:  "lexicon_refresh",
			Params:      `{}`,
		},
		{
			Name:        "系统预制：健康巡检摘要",
			Description: "汇总近 24 小时 artifact/routine/hook 执行状态，默认停用，供晨间待审。",
			HandlerKey:  "health_digest",
			Params:      `{"window_hours":24}`,
		},
	}
	for _, spec := range specs {
		var count int64
		if err := db.WithContext(ctx).Model(&models.Routine{}).
			Where("owner_id = ? AND origin = ? AND handler_key = ?", ownerID, models.RoutineOriginSystem, spec.HandlerKey).
			Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			continue
		}
		next := time.Now().UTC().Add(24 * time.Hour)
		row := models.Routine{
			ID:              uuid.New(),
			OwnerID:         ownerID,
			Name:            spec.Name,
			Description:     spec.Description,
			Origin:          models.RoutineOriginSystem,
			Visibility:      models.RoutineVisibilityPublic,
			Kind:            models.RoutineKindHandler,
			HandlerKey:      spec.HandlerKey,
			Params:          spec.Params,
			SideEffectLevel: models.SideEffectLevelA,
			ScheduleKind:    models.ScheduleKindInterval,
			ScheduleExpr:    "24h",
			Timezone:        "UTC",
			State:           models.RoutineStatePaused,
			NextRunAt:       &next,
		}
		if err := db.WithContext(ctx).Create(&row).Error; err != nil {
			return err
		}
	}
	return nil
}
