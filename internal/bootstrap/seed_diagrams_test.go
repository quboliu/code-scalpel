package bootstrap

import (
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestEnsureSystemDiagramsSeedsPublicBuiltins(t *testing.T) {
	db := newBuiltinDiagramSeedTestDB(t)
	seedPlatformOwner(t, db)

	if err := EnsureSystemDiagrams(db); err != nil {
		t.Fatalf("EnsureSystemDiagrams: %v", err)
	}

	assertBuiltinDiagramVisibility(t, db, int64(len(builtinDiagrams)), 0)

	if err := EnsureSystemDiagrams(db); err != nil {
		t.Fatalf("EnsureSystemDiagrams rerun: %v", err)
	}
	assertBuiltinDiagramVisibility(t, db, int64(len(builtinDiagrams)), 0)
}

func TestEnsureBuiltinDiagramSetsPublicRepairsExistingRows(t *testing.T) {
	db := newBuiltinDiagramSeedTestDB(t)
	seedPlatformOwner(t, db)

	row := models.DiagramSet{
		ID:         uuid.New(),
		Name:       "legacy builtin",
		Engine:     "mermaid",
		Source:     "flowchart TD\nA-->B",
		SourceKind: models.DiagramSourceBuiltin,
		Visibility: models.VisibilityPrivate,
		OwnerID:    uuid.New(),
	}
	if err := db.Create(&row).Error; err != nil {
		t.Fatalf("create legacy builtin: %v", err)
	}

	if err := EnsureBuiltinDiagramSetsPublic(db); err != nil {
		t.Fatalf("EnsureBuiltinDiagramSetsPublic: %v", err)
	}
	assertBuiltinDiagramVisibility(t, db, 1, 0)
}

func newBuiltinDiagramSeedTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("bootstrap_seed_diagrams_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	for _, stmt := range []string{
		`CREATE TABLE users (
			id text primary key,
			email text not null,
			password_hash text not null default '',
			display_name text not null default '',
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			ir text,
			description text,
			thumbnail text,
			thumbnail_status text not null default 'pending',
			author text,
			source_kind text not null,
			visibility text not null default 'private',
			summary text,
			slug text,
			status text not null default 'active',
			owner_id text,
			category_id text,
			latest_version_no integer not null default 1,
			published_version_id text,
			forked_from_id text,
			bound_diagram_template_version_id text,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_tags (
			diagram_id text not null,
			namespace text not null,
			tag text not null,
			weight real,
			locked boolean,
			primary key (diagram_id, namespace, tag)
		)`,
		`CREATE TABLE diagram_index_jobs (
			id text primary key,
			diagram_id text not null,
			status text not null default 'pending',
			attempts integer default 0,
			error_message text,
			locked_at datetime,
			started_at datetime,
			completed_at datetime,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test table: %v", err)
		}
	}
	return db
}

func seedPlatformOwner(t *testing.T, db *gorm.DB) {
	t.Helper()
	user := models.User{
		ID:           uuid.New(),
		Email:        assetcore.PlatformAccountEmail,
		PasswordHash: "test",
		DisplayName:  assetcore.PlatformAccountDisplayName,
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatalf("seed platform owner: %v", err)
	}
}

func assertBuiltinDiagramVisibility(t *testing.T, db *gorm.DB, wantPublic, wantPrivate int64) {
	t.Helper()
	var publicCount int64
	if err := db.Model(&models.DiagramSet{}).
		Where("source_kind = ? AND visibility = ?", models.DiagramSourceBuiltin, models.VisibilityPublic).
		Count(&publicCount).Error; err != nil {
		t.Fatalf("count public builtin diagrams: %v", err)
	}
	if publicCount != wantPublic {
		t.Fatalf("public builtin count = %d, want %d", publicCount, wantPublic)
	}

	var privateCount int64
	if err := db.Model(&models.DiagramSet{}).
		Where("source_kind = ? AND visibility <> ?", models.DiagramSourceBuiltin, models.VisibilityPublic).
		Count(&privateCount).Error; err != nil {
		t.Fatalf("count private builtin diagrams: %v", err)
	}
	if privateCount != wantPrivate {
		t.Fatalf("private builtin count = %d, want %d", privateCount, wantPrivate)
	}
}
