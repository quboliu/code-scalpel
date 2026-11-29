//go:build integration

// Package integration 的 asset 鉴权 e2e —— 把本周期的读鉴权收口（Slice 1：owner/visibility
// 经 pkg/api/access funnel）与 Skill mutate IDOR 修复（Slice 2a：owner-only）固化进测试体系，
// 取代曾经的 ad-hoc curl 验证（task 202606091119 backlog；审查见 202606091119-test-system-audit）。
//
// fail-closed：经 testutil.NewClient → RequireTestStack 护栏，须显式指向一次性测试栈。
// 限流规避：admin 复用 api_test.go 的 getSharedToken，user2 用 sync.Once 缓存——避免 rapid-fire
// 撞 auth publicRateLimit。
//
// 设计取舍：只断言**确定性的安全关键方向**（owner 可读自有 / 非 owner 读私有被拒 403 = 越权防线 /
// IDOR 不可改他人）。不在测试里 toggle 可见性或自建临时项目——这两条会与 bootstrap 对 default
// sample 的周期 reconcile / 对未分析项目的异步清理打架，导致 flaky；其正向（public 可读）产品正确性
// 已由 live ad-hoc 全栈验证覆盖。
package integration

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/tests/testutil"
)

type authProject struct {
	ID         string `json:"id"`
	OwnerID    string `json:"owner_id"`
	Visibility string `json:"visibility"`
}

type authProjectList struct {
	Projects []authProject `json:"projects"`
}

type authSkill struct {
	Slug       string `json:"slug"`
	ID         string `json:"id"`
	OwnerID    string `json:"owner_id"`
	Visibility string `json:"visibility"`
}

type authSkillList struct {
	Skills []authSkill `json:"skills"`
}

const (
	user2Email = "e2e-auth-probe@codescalpel.local"
	user2Pw    = "AuthProbe123456!"
)

var (
	user2TokenOnce sync.Once
	user2Token     string
	user2TokenErr  error
)

func statusOnly(resp *http.Response) int {
	resp.Body.Close()
	return resp.StatusCode
}

// adminClient 返回带共享 admin token 的客户端（NewClient 只做 fail-closed gate + health，
// token 复用 getSharedToken 的 sync.Once 缓存，不重复登录）。
func adminClient(t *testing.T) *testutil.Client {
	t.Helper()
	c := testutil.NewClient(t)
	c.Token = getSharedToken(t)
	return c
}

// user2Client 返回带共享 user2 token 的客户端（注册+登录仅一次，缓存复用）。
func user2Client(t *testing.T) *testutil.Client {
	t.Helper()
	c := testutil.NewClient(t)
	user2TokenOnce.Do(func() {
		st := statusOnly(postAuth(c, "/auth/register",
			map[string]string{"email": user2Email, "password": user2Pw, "display_name": "Auth Probe"}))
		if st != http.StatusCreated && st != http.StatusConflict {
			user2TokenErr = fmt.Errorf("register user2: unexpected status %d", st)
			return
		}
		login := postAuth(c, "/auth/login", map[string]string{"email": user2Email, "password": user2Pw})
		defer login.Body.Close()
		if login.StatusCode != http.StatusOK {
			user2TokenErr = fmt.Errorf("login user2: status %d", login.StatusCode)
			return
		}
		var r struct {
			Token string `json:"token"`
		}
		if err := json.NewDecoder(login.Body).Decode(&r); err != nil {
			user2TokenErr = err
			return
		}
		user2Token = r.Token
	})
	if user2TokenErr != nil {
		t.Fatalf("user2 token: %v", user2TokenErr)
	}
	if user2Token == "" {
		t.Fatal("user2 token unavailable")
	}
	c.Token = user2Token
	return c
}

// TestAssetReadAuthorization 锁定 Slice 1 读鉴权收口的安全关键方向（经 access funnel 的
// /projects/:id/jobs）：owner 读自有私有 → 200；非 owner 读他人私有 → 403（越权防线）。
// 用稳定的 seed 私有样例，不 toggle、不自建（避免与 reconciler/异步清理打架）。
func TestAssetReadAuthorization(t *testing.T) {
	admin := adminClient(t)
	user2 := user2Client(t)

	var pl authProjectList
	admin.DecodeJSON(admin.Get("/projects?page=1&page_size=50"), &pl)
	var pid string
	for _, p := range pl.Projects {
		if p.Visibility == "private" {
			pid = p.ID
			break
		}
	}
	if pid == "" {
		t.Skip("seed 无私有 project，跳过")
	}
	jobs := fmt.Sprintf("/projects/%s/jobs", pid)

	if st := statusOnly(admin.Get(jobs)); st != http.StatusOK {
		t.Fatalf("owner 读自有私有: got %d, want 200", st)
	}
	if st := statusOnly(user2.Get(jobs)); st != http.StatusForbidden {
		t.Fatalf("非 owner 读他人私有（越权防线）: got %d, want 403", st)
	}
}

// TestSkillMutateIDOR 锁定 Slice 2a IDOR 修复：非 owner 不能改/删他人 skill；owner 可改自有；
// 平台账户拥有的内置 skill 只能由其 owner 管理。
func TestSkillMutateIDOR(t *testing.T) {
	admin := adminClient(t)
	user2 := user2Client(t)

	var sl authSkillList
	admin.DecodeJSON(admin.Get("/agent/skills?page=1&page_size=100"), &sl)
	var platformSkillID string
	for _, s := range sl.Skills {
		if s.Slug == "architecture_review" && s.Visibility == "public" && s.OwnerID != "" {
			platformSkillID = s.ID
			break
		}
	}
	if platformSkillID == "" {
		t.Fatal("missing seeded public architecture_review skill owned by the platform account")
	}

	slug := fmt.Sprintf("e2e-idor-probe-%d", time.Now().UnixNano())
	var owned authSkill
	admin.DecodeJSON(admin.Post("/agent/skills/"+platformSkillID+"/copy",
		map[string]string{"name": "e2e-idor-probe", "slug": slug}, http.StatusCreated), &owned)
	if owned.ID == "" || owned.OwnerID == "" {
		t.Fatalf("copy skill: 期望 owned 副本, got %+v", owned)
	}
	defer admin.Delete("/agent/skills/" + owned.ID).Body.Close()

	if st := statusOnly(user2.Put("/agent/skills/"+owned.ID, map[string]string{"description": "hacked"}, 0)); st != http.StatusForbidden {
		t.Fatalf("非 owner PUT 他人 skill（IDOR）: got %d, want 403", st)
	}
	if st := statusOnly(user2.Delete("/agent/skills/" + owned.ID)); st != http.StatusForbidden {
		t.Fatalf("非 owner DELETE 他人 skill（IDOR）: got %d, want 403", st)
	}
	if st := statusOnly(admin.Put("/agent/skills/"+owned.ID, map[string]string{"description": "ok"}, 0)); st != http.StatusOK {
		t.Fatalf("owner PUT 自有 skill: got %d, want 200", st)
	}
	if st := statusOnly(admin.Put("/agent/skills/"+platformSkillID, map[string]string{"description": "x"}, 0)); st != http.StatusForbidden {
		t.Fatalf("任意人 PUT 平台 skill（不可改）: got %d, want 403", st)
	}
}
