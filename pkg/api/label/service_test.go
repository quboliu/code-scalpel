package label

import (
	"errors"
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func newLabelTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	// sqlite cannot run the model's default:gen_random_uuid(); generate the ID
	// in a create hook when it is the nil UUID (mirrors the diagramset tests).
	db.Callback().Create().Before("gorm:create").Register("label_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	stmts := []string{
		`CREATE TABLE studio_labels (id text primary key, owner_id text not null, name text not null, color text, created_at datetime, updated_at datetime, unique(owner_id,name))`,
		`CREATE TABLE label_diagram_sets (label_id text not null, diagram_set_id text not null, created_at datetime, primary key(label_id,diagram_set_id))`,
		`CREATE TABLE label_documents (label_id text not null, document_id text not null, created_at datetime, primary key(label_id,document_id))`,
		`CREATE TABLE diagram_sets (id text primary key, name text, owner_id text, source_kind text)`,
		`CREATE TABLE document_collections (id text primary key, owner_id text)`,
		`CREATE TABLE documents (id text primary key, collection_id text, created_by text)`,
	}
	for _, s := range stmts {
		if err := db.Exec(s).Error; err != nil {
			t.Fatalf("schema: %v", err)
		}
	}
	return db
}

func TestLabelOwnerScopeAndConflict(t *testing.T) {
	db := newLabelTestDB(t)
	svc := NewService(NewGormRepository(db))
	a, b := uuid.New(), uuid.New()

	la, err := svc.CreateLabel(a, "Roadmap", "#f00")
	if err != nil {
		t.Fatalf("CreateLabel A: %v", err)
	}
	// Same owner, same name → conflict.
	if _, err := svc.CreateLabel(a, "Roadmap", ""); !errors.Is(err, ErrLabelConflict) {
		t.Fatalf("dup name err = %v, want ErrLabelConflict", err)
	}
	// Different owner, same name → allowed (owner-scoped uniqueness).
	if _, err := svc.CreateLabel(b, "Roadmap", ""); err != nil {
		t.Fatalf("CreateLabel B same name: %v", err)
	}
	// B cannot mutate A's label.
	newName := "Hijacked"
	if _, err := svc.UpdateLabel(b, la.ID, &newName, nil); !errors.Is(err, ErrLabelNotFound) {
		t.Fatalf("cross-user Update err = %v, want ErrLabelNotFound", err)
	}
	if err := svc.DeleteLabel(b, la.ID); !errors.Is(err, ErrLabelNotFound) {
		t.Fatalf("cross-user Delete err = %v, want ErrLabelNotFound", err)
	}
	// B cannot read A's label members.
	if _, _, err := svc.AssetIDsForLabel(b, la.ID); !errors.Is(err, ErrLabelNotFound) {
		t.Fatalf("cross-user AssetIDsForLabel err = %v, want ErrLabelNotFound", err)
	}
}

func TestLabelAttachOwnerConsistency(t *testing.T) {
	db := newLabelTestDB(t)
	svc := NewService(NewGormRepository(db))
	a, b := uuid.New(), uuid.New()

	// A owns a diagram + a doc (in A's collection).
	diagA := uuid.New()
	db.Exec(`INSERT INTO diagram_sets (id, name, owner_id, source_kind) VALUES (?,?,?,?)`, diagA.String(), "DA", a.String(), "user")
	colA := uuid.New()
	docA := uuid.New()
	db.Exec(`INSERT INTO document_collections (id, owner_id) VALUES (?,?)`, colA.String(), a.String())
	db.Exec(`INSERT INTO documents (id, collection_id, created_by) VALUES (?,?,?)`, docA.String(), colA.String(), a.String())

	// B owns a diagram.
	diagB := uuid.New()
	db.Exec(`INSERT INTO diagram_sets (id, name, owner_id, source_kind) VALUES (?,?,?,?)`, diagB.String(), "DB", b.String(), "user")

	la, err := svc.CreateLabel(a, "Mine", "")
	if err != nil {
		t.Fatalf("CreateLabel: %v", err)
	}

	// A attaches own diagram + doc.
	if err := svc.Attach(a, la.ID, AssetTypeDiagram, diagA); err != nil {
		t.Fatalf("attach own diagram: %v", err)
	}
	if err := svc.Attach(a, la.ID, AssetTypeDoc, docA); err != nil {
		t.Fatalf("attach own doc: %v", err)
	}
	// Idempotent re-attach.
	if err := svc.Attach(a, la.ID, AssetTypeDiagram, diagA); err != nil {
		t.Fatalf("re-attach: %v", err)
	}

	// A cannot attach B's diagram to A's label.
	if err := svc.Attach(a, la.ID, AssetTypeDiagram, diagB); !errors.Is(err, ErrAssetNotOwned) {
		t.Fatalf("attach other's asset err = %v, want ErrAssetNotOwned", err)
	}

	// AssetIDsForLabel returns exactly the two attached.
	dIDs, docIDs, err := svc.AssetIDsForLabel(a, la.ID)
	if err != nil {
		t.Fatalf("AssetIDsForLabel: %v", err)
	}
	if len(dIDs) != 1 || dIDs[0] != diagA {
		t.Fatalf("diagram ids = %v, want [%s]", dIDs, diagA)
	}
	if len(docIDs) != 1 || docIDs[0] != docA {
		t.Fatalf("doc ids = %v, want [%s]", docIDs, docA)
	}

	// Detach removes membership.
	if err := svc.Detach(a, la.ID, AssetTypeDiagram, diagA); err != nil {
		t.Fatalf("detach: %v", err)
	}
	dIDs, _, _ = svc.AssetIDsForLabel(a, la.ID)
	if len(dIDs) != 0 {
		t.Fatalf("after detach diagram ids = %v, want empty", dIDs)
	}

	// LabelsForAssets is owner-scoped: B sees no labels on A's doc.
	m, err := svc.LabelsForAssets(b, AssetTypeDoc, []uuid.UUID{docA})
	if err != nil {
		t.Fatalf("LabelsForAssets B: %v", err)
	}
	if len(m[docA]) != 0 {
		t.Fatalf("B sees labels on A's doc: %v", m[docA])
	}
	// A sees the label on the doc.
	m, err = svc.LabelsForAssets(a, AssetTypeDoc, []uuid.UUID{docA})
	if err != nil {
		t.Fatalf("LabelsForAssets A: %v", err)
	}
	if len(m[docA]) != 1 || m[docA][0] != la.ID {
		t.Fatalf("A label map = %v, want doc->[%s]", m, la.ID)
	}
}
