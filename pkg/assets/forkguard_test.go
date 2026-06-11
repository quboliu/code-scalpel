package assets

import (
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func TestExistingActiveForkID(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(`CREATE TABLE assets (id text primary key, owner_id text, forked_from_id text, status text, is_archived boolean)`).Error; err != nil {
		t.Fatal(err)
	}
	ownerID := uuid.New()
	srcID := uuid.New()
	activeID := uuid.New()
	archivedID := uuid.New()
	if err := db.Exec(`INSERT INTO assets (id, owner_id, forked_from_id, status, is_archived) VALUES (?, ?, ?, ?, ?)`, activeID.String(), ownerID.String(), srcID.String(), "active", false).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(`INSERT INTO assets (id, owner_id, forked_from_id, status, is_archived) VALUES (?, ?, ?, ?, ?)`, archivedID.String(), ownerID.String(), srcID.String(), "archived", false).Error; err != nil {
		t.Fatal(err)
	}

	got, err := ExistingActiveForkID(db, ForkGuardOptions{
		Table:          "assets",
		StatusColumn:   "status",
		InactiveStatus: "archived",
		ArchivedColumn: "is_archived",
	}, ownerID, srcID)
	if err != nil {
		t.Fatal(err)
	}
	if got == nil || *got != activeID {
		t.Fatalf("got %v, want %s", got, activeID)
	}

	missing, err := ExistingActiveForkID(db, ForkGuardOptions{Table: "assets"}, uuid.New(), srcID)
	if err != nil {
		t.Fatal(err)
	}
	if missing != nil {
		t.Fatalf("missing = %v, want nil", missing)
	}
}
