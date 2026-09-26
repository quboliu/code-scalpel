package diagramvisibility

import (
	"context"
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func TestAnonymousCannotUseZeroOwnerAsDraftAccess(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = conn.Close() })
	if err := db.Exec(`CREATE TABLE diagram_sets (id text primary key, owner_id text, visibility text, source_kind text, source text, published_version_id text)`).Error; err != nil {
		t.Fatal(err)
	}
	for _, visibility := range []string{"private", "public"} {
		id := uuid.New()
		if err := db.Exec(`INSERT INTO diagram_sets (id, owner_id, visibility, source_kind, source) VALUES (?, ?, ?, 'user', 'secret-draft')`, id, uuid.Nil, visibility).Error; err != nil {
			t.Fatal(err)
		}
		if _, err := FindVisible(context.Background(), db, uuid.Nil, id); !errors.Is(err, gorm.ErrRecordNotFound) {
			t.Fatalf("anonymous %s zero-owner diagram: error=%v; want not found", visibility, err)
		}
	}
}
