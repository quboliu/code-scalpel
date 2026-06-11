package routine

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestForkPublicRoutineCreatesPausedPrivateCopy(t *testing.T) {
	db := newRoutineServiceTestDB(t)
	svc := NewService(db, nil, nil)
	ownerID := uuid.New()
	forkUserID := uuid.New()
	source := seedRoutine(t, db, models.Routine{
		OwnerID:         ownerID,
		Name:            "Daily Digest",
		Description:     "Summarize automation",
		Origin:          models.RoutineOriginSystem,
		Visibility:      models.RoutineVisibilityPublic,
		Kind:            models.RoutineKindAgentic,
		Prompt:          "summarize",
		Skills:          `["audit"]`,
		Params:          `{"window_days":7}`,
		EnabledToolsets: `["read"]`,
		SideEffectLevel: models.SideEffectLevelA,
		ScheduleKind:    models.ScheduleKindInterval,
		ScheduleExpr:    "1h",
		Timezone:        "UTC",
		State:           models.RoutineStateEnabled,
	})

	forked, err := svc.Fork(context.Background(), forkUserID, source.ID)
	if err != nil {
		t.Fatalf("Fork: %v", err)
	}
	if forked.OwnerID != forkUserID {
		t.Fatalf("owner_id = %s, want %s", forked.OwnerID, forkUserID)
	}
	if forked.Visibility != models.RoutineVisibilityPrivate {
		t.Fatalf("visibility = %q, want private", forked.Visibility)
	}
	if forked.State != models.RoutineStatePaused {
		t.Fatalf("state = %q, want paused", forked.State)
	}
	if forked.NextRunAt != nil {
		t.Fatalf("next_run_at = %v, want nil for paused fork", forked.NextRunAt)
	}
	if forked.ForkedFromID == nil || *forked.ForkedFromID != source.ID {
		t.Fatalf("forked_from_id = %v, want %s", forked.ForkedFromID, source.ID)
	}
	if forked.Prompt != source.Prompt || forked.Skills != source.Skills ||
		forked.ScheduleKind != source.ScheduleKind || forked.ScheduleExpr != source.ScheduleExpr ||
		forked.Params != source.Params || forked.EnabledToolsets != source.EnabledToolsets {
		t.Fatalf("forked routine did not copy source payload: %+v", forked)
	}

	_, err = svc.Fork(context.Background(), forkUserID, source.ID)
	if !errors.Is(err, ErrForkAlreadyExists) {
		t.Fatalf("second Fork err = %v, want ErrForkAlreadyExists", err)
	}
	if !strings.Contains(err.Error(), forked.ID.String()) {
		t.Fatalf("second Fork err = %v, want existing fork id %s", err, forked.ID)
	}
}

func TestForkPrivateRoutineReturnsNotFound(t *testing.T) {
	db := newRoutineServiceTestDB(t)
	svc := NewService(db, nil, nil)
	source := seedRoutine(t, db, models.Routine{
		OwnerID:         uuid.New(),
		Name:            "Private",
		Origin:          models.RoutineOriginUser,
		Visibility:      models.RoutineVisibilityPrivate,
		Kind:            models.RoutineKindAgentic,
		SideEffectLevel: models.SideEffectLevelA,
		ScheduleKind:    models.ScheduleKindInterval,
		ScheduleExpr:    "1h",
		Timezone:        "UTC",
		State:           models.RoutineStateEnabled,
	})

	_, err := svc.Fork(context.Background(), uuid.New(), source.ID)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("Fork private err = %v, want ErrNotFound", err)
	}
}

func newRoutineServiceTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("routine_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	if err := db.Exec(`CREATE TABLE routines (
		id text primary key,
		owner_id text not null,
		name text not null,
		description text,
		origin text not null,
		visibility text not null,
		forked_from_id text,
		kind text not null,
		prompt text,
		skills text,
		handler_key text,
		params text,
		enabled_toolsets text,
		side_effect_level text not null,
		project_id text,
		schedule_kind text not null,
		schedule_expr text not null,
		timezone text not null,
		repeat_times integer,
		repeat_done integer,
		state text not null,
		next_run_at datetime,
		last_run_at datetime,
		consecutive_failures integer,
		created_at datetime,
		updated_at datetime
	)`).Error; err != nil {
		t.Fatalf("create routines: %v", err)
	}
	return db
}

func seedRoutine(t *testing.T, db *gorm.DB, r models.Routine) models.Routine {
	t.Helper()
	if r.ID == uuid.Nil {
		r.ID = uuid.New()
	}
	if r.RepeatDone == 0 {
		r.RepeatDone = 0
	}
	if r.ConsecutiveFailures == 0 {
		r.ConsecutiveFailures = 0
	}
	if err := db.Create(&r).Error; err != nil {
		t.Fatalf("seed routine: %v", err)
	}
	return r
}
