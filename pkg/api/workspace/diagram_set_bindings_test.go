package workspace

import (
	"database/sql"
	"errors"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// newMockedService wires a gorm.DB on top of go-sqlmock so we can drive the
// service through arbitrary DB responses without a real Postgres. It returns
// the Service and the underlying mock so each test case scripts its own
// expectations.
//
// task 202605190346: fault-injection coverage for BindDiagramSet so the
// non-NotFound default-version lookup path can't silently swallow a real
// DB error in the future (P1-5 from review of 202605182307 fusion).
func newMockedService(t *testing.T) (*Service, sqlmock.Sqlmock, *sql.DB) {
	t.Helper()
	sqlDB, mock, err := sqlmock.New(sqlmock.QueryMatcherOption(sqlmock.QueryMatcherRegexp))
	if err != nil {
		t.Fatalf("sqlmock new: %v", err)
	}
	gormDB, err := gorm.Open(postgres.New(postgres.Config{
		Conn: sqlDB,
		// AutoMigrate / version probe — sqlmock can't run them; skip.
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		Logger:                 logger.Default.LogMode(logger.Silent),
		SkipDefaultTransaction: true,
	})
	if err != nil {
		t.Fatalf("gorm open: %v", err)
	}
	return NewService(NewGormRepository(gormDB)), mock, sqlDB
}

// expectProjectFound + expectDiagramFound + expectNoExistingBinding script
// the happy-path "first 3 queries succeed" preamble shared by every test.
func expectProjectFound(mock sqlmock.Sqlmock, projectID uuid.UUID) {
	mock.ExpectQuery(`SELECT \* FROM "projects" WHERE id = `).
		WithArgs(projectID, sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(projectID))
}
func expectDiagramFound(mock sqlmock.Sqlmock, diagramID uuid.UUID) {
	mock.ExpectQuery(`SELECT \* FROM "diagram_sets" WHERE id = `).
		WithArgs(diagramID, sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(diagramID))
}
func expectNoExistingBinding(mock sqlmock.Sqlmock, projectID, diagramID, userID uuid.UUID) {
	mock.ExpectQuery(`SELECT \* FROM "codeset_diagram_sets" WHERE project_id = .+ AND diagram_set_id = .+ AND user_id = `).
		WithArgs(projectID, diagramID, userID, sqlmock.AnyArg()).
		WillReturnError(gorm.ErrRecordNotFound)
}

// TestBindDiagramSet_DefaultVersionDBError verifies that a non-NotFound error
// from the default-version SELECT propagates to the caller and the function
// does NOT proceed to Create the binding (which would silently lose the
// version pointer the user actually wanted).
//
// This is the P1-5 hotfix's contract: BindDiagramSet was previously
// swallowing every err == nil branch; the refactor distinguishes
// ErrRecordNotFound (legal: bind w/o version) from any other error (fatal).
func TestBindDiagramSet_DefaultVersionDBError(t *testing.T) {
	svc, mock, db := newMockedService(t)
	defer db.Close()

	projectID := uuid.New()
	diagramID := uuid.New()
	userID := uuid.New()
	injected := errors.New("connection reset by peer")

	expectProjectFound(mock, projectID)
	expectDiagramFound(mock, diagramID)
	expectNoExistingBinding(mock, projectID, diagramID, userID)

	// Default version lookup — the failure mode under test.
	mock.ExpectQuery(`SELECT \* FROM "diagram_set_versions" WHERE diagram_set_id = .+ AND is_default = `).
		WithArgs(diagramID, true, sqlmock.AnyArg()).
		WillReturnError(injected)

	// No INSERT must be expected: the function should bail out here.

	binding, err := svc.BindDiagramSet(projectID, diagramID, userID)
	if binding != nil {
		t.Fatalf("binding should be nil on DB error, got %+v", binding)
	}
	if err == nil || err.Error() != injected.Error() {
		t.Fatalf("expected injected error %q, got %v", injected, err)
	}
	if remaining := mock.ExpectationsWereMet(); remaining != nil {
		t.Errorf("unmet sqlmock expectations: %v", remaining)
	}
}

// TestBindDiagramSet_NoDefaultVersionIsLegal proves that ErrRecordNotFound
// during the default-version lookup is NOT propagated — the binding is
// still created, just with version_id = NULL. This is the "legal" branch
// the switch in diagram_set_bindings.go calls out.
func TestBindDiagramSet_NoDefaultVersionIsLegal(t *testing.T) {
	svc, mock, db := newMockedService(t)
	defer db.Close()

	projectID := uuid.New()
	diagramID := uuid.New()
	userID := uuid.New()

	expectProjectFound(mock, projectID)
	expectDiagramFound(mock, diagramID)
	expectNoExistingBinding(mock, projectID, diagramID, userID)

	// Default version absent — binding should still succeed without version.
	mock.ExpectQuery(`SELECT \* FROM "diagram_set_versions" WHERE diagram_set_id = .+ AND is_default = `).
		WithArgs(diagramID, true, sqlmock.AnyArg()).
		WillReturnError(gorm.ErrRecordNotFound)

	bindingID := uuid.New()
	mock.ExpectQuery(`INSERT INTO "codeset_diagram_sets"`).
		WithArgs(sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg(), sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(bindingID))

	// Preload reloads — return shallow row so the function can return.
	mock.ExpectQuery(`SELECT \* FROM "codeset_diagram_sets" WHERE id = `).
		WithArgs(sqlmock.AnyArg(), sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id", "version_id"}).AddRow(bindingID, nil))

	binding, err := svc.BindDiagramSet(projectID, diagramID, userID)
	if err != nil {
		t.Fatalf("legal NotFound path must not error, got %v", err)
	}
	if binding == nil {
		t.Fatal("legal NotFound path must return a binding, got nil")
	}
	if binding.VersionID != nil {
		t.Errorf("expected version_id nil when no default version exists, got %v", binding.VersionID)
	}
	// 注：Preload chain (DiagramSet, Version) 在 INSERT 之后用 First reload —
	// 这里我们只 mock 了一次 reload 查询；如果 gorm 内部还发了 preload 子查询，
	// ExpectationsWereMet 会立刻提示。当前在测试 fault-injection 主路径，
	// preload 链路的更细节断言留给独立 integration test。
}
