package assets

import (
	"testing"

	"github.com/google/uuid"
)

func TestScopeClauses(t *testing.T) {
	userID := uuid.New()

	tests := []struct {
		name string
		got  QueryScope
		sql  string
		args []any
	}{
		{
			name: "own",
			got:  Scope("").Own(userID),
			sql:  "owner_id = ?",
			args: []any{userID},
		},
		{
			name: "public",
			got:  Scope("").Public(),
			sql:  "visibility = ?",
			args: []any{PublicVisibility},
		},
		{
			name: "visible",
			got:  Scope("").Visible(userID),
			sql:  "owner_id = ? OR (visibility = ?)",
			args: []any{userID, PublicVisibility},
		},
		{
			name: "public published only",
			got:  Scope("t").Public().PublishedOnly(),
			sql:  "t.visibility = ? AND t.published_version_id IS NOT NULL",
			args: []any{PublicVisibility},
		},
		{
			name: "visible published only keeps owner drafts",
			got:  Scope("t").Visible(userID).PublishedOnly(),
			sql:  "t.owner_id = ? OR (t.visibility = ? AND t.published_version_id IS NOT NULL)",
			args: []any{userID, PublicVisibility},
		},
		{
			name: "visible version equality",
			got:  Scope("t").Visible(userID).PublishedPointerEquals("v.id"),
			sql:  "t.owner_id = ? OR (t.visibility = ? AND t.published_version_id = v.id)",
			args: []any{userID, PublicVisibility},
		},
		{
			name: "custom document pointer",
			got: ScopeFor(ScopeColumns{
				PublishedPointer: "published_revision_id",
				PublicValue:      "public",
			}).Public().PublishedOnly(),
			sql:  "visibility = ? AND published_revision_id IS NOT NULL",
			args: []any{"public"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sql, args := tt.got.Clause()
			if sql != tt.sql {
				t.Fatalf("sql = %q, want %q", sql, tt.sql)
			}
			if len(args) != len(tt.args) {
				t.Fatalf("args len = %d, want %d", len(args), len(tt.args))
			}
			for i := range args {
				if args[i] != tt.args[i] {
					t.Fatalf("arg[%d] = %v, want %v", i, args[i], tt.args[i])
				}
			}
		})
	}
}

func TestCanReadAndCanMutate(t *testing.T) {
	owner := uuid.New()
	other := uuid.New()
	if !CanRead(owner, owner, false) {
		t.Fatal("owner should read private asset")
	}
	if !CanRead(other, owner, true) {
		t.Fatal("other should read public asset")
	}
	if CanRead(other, owner, false) {
		t.Fatal("other should not read private asset")
	}
	if !CanMutate(owner, owner) {
		t.Fatal("owner should mutate")
	}
	if CanMutate(other, owner) {
		t.Fatal("other should not mutate")
	}
}
