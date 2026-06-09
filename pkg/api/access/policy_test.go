package access

import (
	"testing"

	"github.com/google/uuid"
)

func TestCanRead(t *testing.T) {
	owner := uuid.New()
	other := uuid.New()
	ownerPtr := &owner

	cases := []struct {
		name   string
		actor  uuid.UUID
		owner  *uuid.UUID
		shared bool
		want   bool
	}{
		{"owner reads own private", owner, ownerPtr, false, true},
		{"owner reads own shared", owner, ownerPtr, true, true},
		{"other reads private → no", other, ownerPtr, false, false},
		{"other reads shared → yes", other, ownerPtr, true, true},
		{"platform(nil owner) private → no", other, nil, false, false},
		{"platform(nil owner) shared → yes", other, nil, true, true},
	}
	for _, c := range cases {
		if got := CanRead(c.actor, c.owner, c.shared); got != c.want {
			t.Errorf("%s: CanRead = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestCanMutate(t *testing.T) {
	owner := uuid.New()
	other := uuid.New()
	if !CanMutate(owner, &owner) {
		t.Error("owner should mutate own asset")
	}
	if CanMutate(other, &owner) {
		t.Error("non-owner must not mutate")
	}
	if CanMutate(other, nil) {
		t.Error("platform/system asset (nil owner) must never be user-mutable")
	}
}

func TestVisibleClause(t *testing.T) {
	actor := uuid.New()

	// owner-only
	sql, args := VisibleClause(actor)
	if sql != "owner_id = ?" || len(args) != 1 || args[0] != actor {
		t.Errorf("owner-only clause wrong: %q %v", sql, args)
	}

	// owner ∪ shared (e.g. project=public / paradigm=system)
	sql, args = VisibleClause(actor, "public")
	if sql != "owner_id = ? OR visibility IN ?" || len(args) != 2 || args[0] != actor {
		t.Errorf("owner-or-shared clause wrong: %q %v", sql, args)
	}
}

func TestVisibleClauseCol(t *testing.T) {
	actor := uuid.New()

	// 无限定符 == VisibleClause（委托等价）
	sql, args := VisibleClauseCol("", actor, "public")
	if sql != "owner_id = ? OR visibility IN ?" || len(args) != 2 {
		t.Errorf("empty-qualifier clause wrong: %q %v", sql, args)
	}

	// 表限定（JOIN 场景）
	sql, args = VisibleClauseCol("projects", actor, "public")
	if sql != "projects.owner_id = ? OR projects.visibility IN ?" || len(args) != 2 || args[0] != actor {
		t.Errorf("qualified owner-or-shared clause wrong: %q %v", sql, args)
	}

	// 表别名 + 仅 owner（无 shared）
	sql, args = VisibleClauseCol("t", actor)
	if sql != "t.owner_id = ?" || len(args) != 1 || args[0] != actor {
		t.Errorf("qualified owner-only clause wrong: %q %v", sql, args)
	}
}
