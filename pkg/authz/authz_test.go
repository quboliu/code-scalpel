package authz

import (
	"testing"

	"github.com/google/uuid"
)

var (
	alice = uuid.MustParse("11111111-1111-1111-1111-111111111111")
	bob   = uuid.MustParse("22222222-2222-2222-2222-222222222222")
)

// publicRes 实现 PublicReadable。
type publicRes struct {
	owner  uuid.UUID
	public bool
}

func (p publicRes) ResourceOwner() uuid.UUID { return p.owner }
func (p publicRes) IsPublic() bool           { return p.public }

// collabRes 实现 Collaborative。
type collabRes struct {
	owner uuid.UUID
	roles map[uuid.UUID]string
}

func (c collabRes) ResourceOwner() uuid.UUID { return c.owner }
func (c collabRes) CollaboratorRole(u uuid.UUID) (string, bool) {
	r, ok := c.roles[u]
	return r, ok
}

func TestCanOwnerOnly(t *testing.T) {
	// 收敛前 `OwnerID != userID` 的等价性：owner 命中放行，非 owner 拒绝，
	// 且 action 不影响 owner-only 结果。
	for _, a := range []Action{ActionRead, ActionWrite, ActionDelete} {
		if !Can(User(alice), a, Owned(alice)) {
			t.Fatalf("owner alice should be allowed for %s", a)
		}
		if Can(User(bob), a, Owned(alice)) {
			t.Fatalf("non-owner bob must be denied for %s (IDOR)", a)
		}
	}
}

func TestCanRejectsNilAndZeroOwner(t *testing.T) {
	if Can(User(uuid.Nil), ActionRead, Owned(uuid.Nil)) {
		t.Fatal("zero owner must not match zero subject (fail-closed)")
	}
	if Can(User(alice), ActionRead, nil) {
		t.Fatal("nil resource must be denied")
	}
}

func TestCanPublicRead(t *testing.T) {
	pub := publicRes{owner: alice, public: true}
	priv := publicRes{owner: alice, public: false}

	// 非 owner 对 public 资源可 read，但不可 write/delete。
	if !Can(User(bob), ActionRead, pub) {
		t.Fatal("public resource should allow non-owner read")
	}
	if Can(User(bob), ActionWrite, pub) {
		t.Fatal("public resource must not allow non-owner write")
	}
	if Can(User(bob), ActionDelete, pub) {
		t.Fatal("public resource must not allow non-owner delete")
	}
	// 私有资源非 owner 一律拒。
	if Can(User(bob), ActionRead, priv) {
		t.Fatal("private resource must deny non-owner read")
	}
	// owner 仍全权。
	if !Can(User(alice), ActionWrite, pub) {
		t.Fatal("owner should retain full access on public resource")
	}
}

func TestCanCollaboratorRoles(t *testing.T) {
	res := collabRes{owner: alice, roles: map[uuid.UUID]string{
		bob: "viewer",
	}}
	// viewer 只读。
	if !Can(User(bob), ActionRead, res) {
		t.Fatal("viewer should read")
	}
	if Can(User(bob), ActionWrite, res) {
		t.Fatal("viewer must not write")
	}
	// editor 读写删。
	res.roles[bob] = "editor"
	if !Can(User(bob), ActionWrite, res) || !Can(User(bob), ActionDelete, res) {
		t.Fatal("editor should write and delete")
	}
	// 未知角色一律拒。
	res.roles[bob] = "stranger"
	if Can(User(bob), ActionRead, res) {
		t.Fatal("unknown role must be denied")
	}
	// 无协作记录的用户被拒。
	unknown := uuid.MustParse("33333333-3333-3333-3333-333333333333")
	if Can(User(unknown), ActionRead, res) {
		t.Fatal("non-collaborator must be denied")
	}
}
