package bootstrap

import (
	"context"
	"crypto/md5"
	"encoding/hex"
	"io"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

type fakeGinDemoStore struct {
	objects map[string][]byte
}

func newFakeGinDemoStore() *fakeGinDemoStore {
	return &fakeGinDemoStore{objects: map[string][]byte{}}
}

func (s *fakeGinDemoStore) ObjectExists(_ context.Context, objectKey string) (bool, error) {
	_, ok := s.objects[objectKey]
	return ok, nil
}

func (s *fakeGinDemoStore) StatObject(_ context.Context, objectKey string) (*s3.ObjectInfo, error) {
	obj, ok := s.objects[objectKey]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	sum := md5.Sum(obj)
	return &s3.ObjectInfo{
		ETag:         hex.EncodeToString(sum[:]),
		Size:         int64(len(obj)),
		LastModified: time.Now().UTC(),
	}, nil
}

func (s *fakeGinDemoStore) Upload(_ context.Context, objectKey string, reader io.Reader, _ int64, _ string) error {
	b, err := io.ReadAll(reader)
	if err != nil {
		return err
	}
	s.objects[objectKey] = b
	return nil
}

func newGinDemoTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE users (
			id uuid PRIMARY KEY,
			email text NOT NULL,
			password_hash text NOT NULL,
			display_name text NOT NULL,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE projects (
			id uuid PRIMARY KEY,
			owner_id uuid NOT NULL,
			name text NOT NULL,
			description text,
			visibility text NOT NULL,
			source_type text NOT NULL,
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE jobs (
			id uuid PRIMARY KEY,
			project_id uuid NOT NULL,
			status text NOT NULL,
			job_type text NOT NULL,
			priority integer NOT NULL,
			queue_lane text NOT NULL DEFAULT 'interactive',
			available_at datetime,
			max_attempts integer NOT NULL DEFAULT 0,
			error_class text NOT NULL DEFAULT 'unknown',
			worker_id text,
			language text NOT NULL,
			commit_hash text,
			analyzer_version text,
			progress integer,
			options text,
			error_message text,
			attempts integer,
			locked_at datetime,
			started_at datetime,
			completed_at datetime,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_collections (
			id uuid PRIMARY KEY,
			owner_id uuid NOT NULL,
			name text NOT NULL,
			slug text NOT NULL,
			icon text,
			description text,
			sort_order integer NOT NULL DEFAULT 0,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id uuid PRIMARY KEY,
			collection_id uuid NOT NULL,
			owner_id uuid NOT NULL,
			visibility text NOT NULL DEFAULT 'private',
			parent_id uuid,
			title text NOT NULL,
			icon text,
			tags text NOT NULL DEFAULT '[]',
			content text NOT NULL DEFAULT '{}',
			markdown text,
			framework text,
			attachments text NOT NULL DEFAULT '{}',
			bound_template_version_id uuid,
			current_revision_id uuid,
			published_revision_id uuid,
			forked_from_id uuid,
			forked_from_version_id uuid,
			source_space_item_id uuid,
			sort_order integer NOT NULL DEFAULT 0,
			word_count integer NOT NULL DEFAULT 0,
			is_archived boolean NOT NULL DEFAULT false,
			is_pinned boolean NOT NULL DEFAULT false,
			created_by uuid NOT NULL,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_sets (
			id uuid PRIMARY KEY,
			name text NOT NULL,
			engine text NOT NULL,
			source text NOT NULL,
			ir text,
			description text,
			thumbnail text,
			thumbnail_status text NOT NULL DEFAULT 'pending',
			author text,
			source_kind text NOT NULL DEFAULT 'user',
			summary text,
			slug text,
			status text NOT NULL DEFAULT 'active',
			owner_id uuid NOT NULL,
			visibility text NOT NULL DEFAULT 'private',
			category_id uuid,
			latest_version_no integer NOT NULL DEFAULT 1,
			published_version_id uuid,
			forked_from_id uuid,
			bound_diagram_template_version_id uuid,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_tags (
			diagram_id uuid NOT NULL,
			namespace text NOT NULL,
			tag text NOT NULL,
			weight real DEFAULT 1,
			locked boolean DEFAULT false,
			PRIMARY KEY (diagram_id, namespace, tag)
		)`,
		`CREATE TABLE diagram_set_versions (
			id uuid PRIMARY KEY,
			diagram_set_id uuid NOT NULL,
			version_no integer NOT NULL,
			title text,
			system_prompt text NOT NULL DEFAULT '',
			instruction_prompt text NOT NULL DEFAULT '',
			content_schema text NOT NULL DEFAULT '{}',
			template_body text NOT NULL,
			content_json text,
			theme_config text NOT NULL DEFAULT '{}',
			validation_rules text NOT NULL DEFAULT '{}',
			ir text,
			is_default boolean NOT NULL DEFAULT false,
			created_by uuid,
			created_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create test table: %v", err)
		}
	}
	return db
}

func seedGinDemoUser(t *testing.T, db *gorm.DB) models.User {
	t.Helper()
	user := models.User{
		ID:           uuid.New(),
		Email:        "admin@codescalpel.local",
		PasswordHash: "test",
		DisplayName:  "Admin",
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatalf("seed demo user: %v", err)
	}
	return user
}

func demoSeedConfig() config.DemoUserConfig {
	return config.DemoUserConfig{
		Enabled:     true,
		Email:       "admin@codescalpel.local",
		Password:    "Admin123456!",
		DisplayName: "Platform Admin",
	}
}
