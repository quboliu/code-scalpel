package space

import (
	"context"
	"database/sql"
	"errors"
	"regexp"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// -----------------------------------------------------------------------------
// Pure-function helpers
//
// These cover the validation surface that all destructive paths (Delete /
// Rename / cleanup) lean on. Keeping them pure lets the test run with no
// database and no mocking — broken validation here means broken safety
// everywhere downstream.
// -----------------------------------------------------------------------------

func TestCleanSpacePath(t *testing.T) {
	cases := []struct {
		name      string
		input     string
		expectErr bool
		expectOut string
	}{
		{"simple", "notes.md", false, "notes.md"},
		{"nested", "diagrams/runtime.dot", false, "diagrams/runtime.dot"},
		{"trim spaces", "  notes.md  ", false, "notes.md"},
		{"leading slash rejected", "/notes.md", true, ""},
		{"backslash rejected", "a\\b", true, ""},
		{"empty rejected", "", true, ""},
		{"only dots rejected", ".", true, ""},
		{"parent traversal rejected", "../escape", true, ""},
		{"inner parent rejected", "a/../b", true, ""},
		{"control character rejected", "a/\x00b", true, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			out, err := cleanSpacePath(c.input)
			if c.expectErr {
				if err == nil {
					t.Fatalf("expected error, got %q", out)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if out != c.expectOut {
				t.Fatalf("got %q want %q", out, c.expectOut)
			}
		})
	}
}

func TestProfileGroupFromArtifactRunPreservesQueuedAndRunningStates(t *testing.T) {
	projectID := uuid.New()
	runID := uuid.New()
	cases := []struct {
		name      string
		runStatus models.ArtifactRunStatus
		want      string
	}{
		{"pending is queued", models.ArtifactRunStatusPending, models.SpaceProfileStatusQueued},
		{"running is generating", models.ArtifactRunStatusRunning, models.SpaceProfileStatusGenerating},
		{"failed is failed", models.ArtifactRunStatusFailed, models.SpaceProfileStatusFailed},
		{"succeeded is ready", models.ArtifactRunStatusSucceeded, models.SpaceProfileStatusReady},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			group := profileGroupFromArtifactRun(projectID, models.ArtifactRun{
				ID:              runID,
				ProjectID:       projectID,
				AnalysisVersion: "analysis",
				Track:           models.ArtifactTrackProfile,
				Status:          tc.runStatus,
				ArtifactMeta:    "{}",
			}, nil, nil)
			if group.Status != tc.want {
				t.Fatalf("status = %s, want %s", group.Status, tc.want)
			}
		})
	}
}

func TestIsSubPath(t *testing.T) {
	cases := []struct {
		base, candidate string
		want            bool
	}{
		{"a/b", "a/b", true},
		{"a/b", "a/b/c", true},
		{"a/b", "a/b/c/d", true},
		{"a/b", "a/bc", false}, // bc is not under b
		{"a", "abc", false},    // common prefix isn't enough
		{"a/b", "x/y", false},
		{"", "anything", false},
	}
	for _, c := range cases {
		got := isSubPath(c.base, c.candidate)
		if got != c.want {
			t.Errorf("isSubPath(%q, %q) = %v, want %v", c.base, c.candidate, got, c.want)
		}
	}
}

func TestLikeSubtreePrefix(t *testing.T) {
	cases := []struct {
		in, want string
	}{
		{"a", "a/%"},
		{"dir/file", "dir/file/%"},
		// LIKE-injection prevention: percent and underscore in path must be
		// escaped so a malicious path can't broaden the match.
		{"a%b", `a\%b/%`},
		{"a_b", `a\_b/%`},
		{"a\\b", `a\\b/%`},
	}
	for _, c := range cases {
		got := likeSubtreePrefix(c.in)
		if got != c.want {
			t.Errorf("likeSubtreePrefix(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

func TestIsSystemItemAndEnsure(t *testing.T) {
	plain := models.ProjectSpaceItem{}
	withRole := models.ProjectSpaceItem{ProfileRole: models.SpaceProfileRoleProject}
	groupID := uuid.New()
	withGroup := models.ProjectSpaceItem{ProfileGroupID: &groupID}

	if isSystemItem(plain) {
		t.Fatal("plain item must not be a system item")
	}
	if !isSystemItem(withRole) {
		t.Fatal("item with profile_role must be system")
	}
	if !isSystemItem(withGroup) {
		t.Fatal("item with profile_group_id must be system")
	}

	svc := &Service{}
	if err := svc.ensureNoSystemItems([]models.ProjectSpaceItem{plain, plain}); err != nil {
		t.Fatalf("ensureNoSystemItems plain: unexpected %v", err)
	}
	// Subtree-level guard: any single descendant being a system item must
	// reject the whole operation. This is the codex-review blocker #3
	// regression test.
	if err := svc.ensureNoSystemItems([]models.ProjectSpaceItem{plain, withRole, plain}); !errors.Is(err, ErrSpaceProtectedItem) {
		t.Fatalf("expected ErrSpaceProtectedItem, got %v", err)
	}
	if err := svc.ensureNoSystemItems([]models.ProjectSpaceItem{withGroup}); !errors.Is(err, ErrSpaceProtectedItem) {
		t.Fatalf("expected ErrSpaceProtectedItem for profile_group_id, got %v", err)
	}
}

func TestInferFileKind(t *testing.T) {
	cases := []struct {
		path, kind, mime, ext string
	}{
		{"notes.md", models.SpaceFileKindMarkdown, "text/markdown; charset=utf-8", ".md"},
		{"a.MARKDOWN", models.SpaceFileKindMarkdown, "text/markdown; charset=utf-8", ".markdown"},
		{"data.csv", models.SpaceFileKindCSV, "text/csv; charset=utf-8", ".csv"},
		{"runtime.dot", models.SpaceFileKindGraphviz, "text/vnd.graphviz; charset=utf-8", ".dot"},
		{"flow.gv", models.SpaceFileKindGraphviz, "text/vnd.graphviz; charset=utf-8", ".gv"},
		{"architecture.mmd", models.SpaceFileKindMermaid, "text/vnd.mermaid; charset=utf-8", ".mmd"},
		{"sketch.drawio", models.SpaceFileKindDrawio, "application/xml; charset=utf-8", ".drawio"},
		{"board.excalidraw", models.SpaceFileKindExcalidraw, "application/json; charset=utf-8", ".excalidraw"},
		{"diagram.d2", models.SpaceFileKindD2, "text/plain; charset=utf-8", ".d2"},
		{"logo.svg", models.SpaceFileKindSVG, "image/svg+xml", ".svg"},
		{"cover.PNG", models.SpaceFileKindImage, "image/png", ".png"},
		{"shot.jpg", models.SpaceFileKindImage, "image/jpeg", ".jpg"},
		{"shot.jpeg", models.SpaceFileKindImage, "image/jpeg", ".jpeg"},
		{"unknown.xyz", models.SpaceFileKindUnknown, "text/plain; charset=utf-8", ".xyz"},
	}
	for _, c := range cases {
		kind, mime, ext := inferFileKind(c.path, models.SpaceItemTypeFile)
		if kind != c.kind || mime != c.mime || ext != c.ext {
			t.Errorf("inferFileKind(%q) = (%q, %q, %q), want (%q, %q, %q)",
				c.path, kind, mime, ext, c.kind, c.mime, c.ext)
		}
	}
	// Directories always come back as unknown — the kind only applies to files.
	k, _, _ := inferFileKind("anything", models.SpaceItemTypeDirectory)
	if k != models.SpaceFileKindUnknown {
		t.Fatalf("directory must be unknown kind, got %q", k)
	}
}

func TestUploadContentForKind(t *testing.T) {
	textKinds := []string{
		models.SpaceFileKindMarkdown,
		models.SpaceFileKindCSV,
		models.SpaceFileKindGraphviz,
		models.SpaceFileKindMermaid,
		models.SpaceFileKindSVG,
		models.SpaceFileKindDrawio,
		models.SpaceFileKindExcalidraw,
		models.SpaceFileKindD2,
	}
	for _, k := range textKinds {
		content, encoding, err := uploadContentForKind(k, []byte("hello"))
		if err != nil {
			t.Fatalf("text kind %q: unexpected err %v", k, err)
		}
		if encoding != "utf-8" || content != "hello" {
			t.Fatalf("text kind %q: got encoding=%q content=%q", k, encoding, content)
		}
	}
	// Image goes through base64 so binary payloads survive intact.
	content, encoding, err := uploadContentForKind(models.SpaceFileKindImage, []byte{0x00, 0xff})
	if err != nil {
		t.Fatalf("image: unexpected err %v", err)
	}
	if encoding != "base64" || content != "AP8=" {
		t.Fatalf("image: got encoding=%q content=%q", encoding, content)
	}
	// Unknown kind must be refused outright — never let an upload slip
	// through as raw text just because we guessed wrong on extension.
	if _, _, err := uploadContentForKind(models.SpaceFileKindUnknown, []byte("x")); !errors.Is(err, ErrUnsupportedContent) {
		t.Fatalf("unknown kind: expected ErrUnsupportedContent, got %v", err)
	}
	// Non-UTF8 bytes for a text kind must also be rejected.
	if _, _, err := uploadContentForKind(models.SpaceFileKindMarkdown, []byte{0xff, 0xfe}); !errors.Is(err, ErrUnsupportedContent) {
		t.Fatalf("non-utf8: expected ErrUnsupportedContent, got %v", err)
	}
}

// -----------------------------------------------------------------------------
// sqlmock-based integration tests
//
// These don't try to exhaustively script the SQL of DeleteItem / RenameItem
// — that would be a thousand brittle regexes. Instead they pin the two
// subtree-system-file invariants that pre-empt the actual destructive SQL:
// a single profile-role descendant must abort the whole transaction with
// ErrSpaceProtectedItem before any DELETE / UPDATE runs.
// -----------------------------------------------------------------------------

func newMockedService(t *testing.T) (*Service, sqlmock.Sqlmock, *sql.DB) {
	t.Helper()
	sqlDB, mock, err := sqlmock.New(sqlmock.QueryMatcherOption(sqlmock.QueryMatcherRegexp))
	if err != nil {
		t.Fatalf("sqlmock new: %v", err)
	}
	gormDB, err := gorm.Open(postgres.New(postgres.Config{
		Conn:                 sqlDB,
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		Logger:                 logger.Default.LogMode(logger.Silent),
		SkipDefaultTransaction: true,
	})
	if err != nil {
		t.Fatalf("gorm open: %v", err)
	}
	// task 202605240923-m1-T3 + 202605241104-FU1: nil s3 + nil cache so
	// the service falls back to the legacy inline path + direct DB reads —
	// these tests don't exercise object storage or Redis.
	return NewService(NewGormRepository(gormDB), nil, nil), mock, sqlDB
}

func expectAuthorizeProjectOwner(mock sqlmock.Sqlmock, projectID, ownerID uuid.UUID) {
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "projects" WHERE id = `)).
		WithArgs(projectID, sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id", "owner_id", "visibility"}).AddRow(projectID, ownerID, models.VisibilityPublic))
}

// TestDeleteItem_BlocksWhenSubtreeContainsSystemFile is the regression test
// for codex blocker #3 ("subtree system-file protection"): deleting a parent
// directory whose subtree contains profile-card.md must abort with
// ErrSpaceProtectedItem before any rows are deleted.
func TestDeleteItem_BlocksWhenSubtreeContainsSystemFile(t *testing.T) {
	svc, mock, sqlDB := newMockedService(t)
	defer sqlDB.Close()

	projectID := uuid.New()
	userID := uuid.New()
	rootID := uuid.New()
	childID := uuid.New()

	expectAuthorizeProjectOwner(mock, projectID, userID)

	// Transaction BEGIN
	mock.ExpectBegin()
	// Lookup of root directory (FOR UPDATE). The actual SQL is wrapped in
	// GORM-generated extras (extra deleted_at predicate, ORDER BY, LIMIT)
	// so the pattern only pins the parts we care about.
	mock.ExpectQuery(`SELECT \* FROM "project_space_items".*FOR UPDATE`).
		WithArgs(projectID, "docs", sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id", "owner_id", "item_type", "profile_role", "path"}).
			AddRow(rootID, userID, models.SpaceItemTypeDirectory, "", "docs"))
	// Subtree query — includes a child with profile_role set so the guard
	// must trip and the transaction must roll back.
	mock.ExpectQuery(`SELECT \* FROM "project_space_items".*path LIKE.*FOR UPDATE`).
		WithArgs(projectID, "docs", `docs/%`).
		WillReturnRows(sqlmock.NewRows([]string{"id", "owner_id", "item_type", "profile_role", "path"}).
			AddRow(rootID, userID, models.SpaceItemTypeDirectory, "", "docs").
			AddRow(childID, userID, models.SpaceItemTypeFile, models.SpaceProfileRoleProject, "docs/profile-card.md"))
	// No DELETE expected — guard must abort before it. Rollback.
	mock.ExpectRollback()

	_, err := svc.DeleteItem(context.Background(), projectID, userID, "docs", nil)
	if !errors.Is(err, ErrSpaceProtectedItem) {
		t.Fatalf("expected ErrSpaceProtectedItem, got %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("sqlmock expectations: %v", err)
	}
}

// TestDeleteItem_OptimisticLockConflict is the regression test for blocker
// #5 (optimistic lock): when the caller passes expected_revision_id but the
// current item revision differs, the delete must return ErrRevisionConflict
// before doing any work.
func TestDeleteItem_OptimisticLockConflict(t *testing.T) {
	svc, mock, sqlDB := newMockedService(t)
	defer sqlDB.Close()

	projectID := uuid.New()
	userID := uuid.New()
	itemID := uuid.New()
	currentRev := uuid.New()
	expectedRev := uuid.New().String() // different revision → conflict

	expectAuthorizeProjectOwner(mock, projectID, userID)
	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT \* FROM "project_space_items".*FOR UPDATE`).
		WithArgs(projectID, "notes.md", sqlmock.AnyArg()).
		WillReturnRows(sqlmock.NewRows([]string{"id", "owner_id", "item_type", "current_revision_id", "path"}).
			AddRow(itemID, userID, models.SpaceItemTypeFile, currentRev, "notes.md"))
	mock.ExpectRollback()

	_, err := svc.DeleteItem(context.Background(), projectID, userID, "notes.md", &expectedRev)
	if !errors.Is(err, ErrRevisionConflict) {
		t.Fatalf("expected ErrRevisionConflict, got %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("sqlmock expectations: %v", err)
	}
}

// TestRenameItem_RejectsMoveIntoSelf catches the recursive-move trap:
// moving `a/b` into `a/b/x` (inside its own subtree) must fail with
// ErrInvalidPath after authorize but before any SQL touches the subtree.
func TestRenameItem_RejectsMoveIntoSelf(t *testing.T) {
	svc, mock, sqlDB := newMockedService(t)
	defer sqlDB.Close()

	projectID := uuid.New()
	userID := uuid.New()
	expectAuthorizeProjectOwner(mock, projectID, userID)

	_, _, err := svc.RenameItem(context.Background(), projectID, userID, RenameItemRequest{
		FromPath: "a/b",
		ToPath:   "a/b/x",
	})
	if !errors.Is(err, ErrInvalidPath) {
		t.Fatalf("expected ErrInvalidPath for move into self, got %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("sqlmock expectations: %v", err)
	}
}
