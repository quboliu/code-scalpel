package profile

// profile 跨租户越权（BOLA/IDOR）回归测试 —— task 202607120521。
//
// 背景：架构评审 0712 亲验坐实——全新注册的普通用户 B，拿 B 自己的 token 去打 admin
// 所有的 project，`GET /projects/{admin的id}/profile/list` 返回 **HTTP 200**。整个
// pkg/api/profile 包是全后端唯一一个零授权模块：三个 handler 只取 c.Param("id")，
// 从不读认证用户。
//
// 这组测试是那个洞的回归钉子。授权路由门（pkg/api/authz_route_gate_test.go）只能证明
// 「handler 取得了调用者身份」这个**必要条件**；「授权判定写对了」必须由这里证明。
// 两者分工明确，谁也不冒充谁。

import (
	"bytes"
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// stubRepo 是一个内存 Repository：一个 project 属于 ownerID，且已有一条 profile。
type stubRepo struct {
	projectID uuid.UUID
	ownerID   uuid.UUID
	profileID uuid.UUID

	createCalls int // 记录写入次数——用来证明越权 Upload **没有落库**
}

func (r *stubRepo) FindProjectByID(_ context.Context, projectID uuid.UUID) (*models.Project, error) {
	if projectID != r.projectID {
		return nil, gorm.ErrRecordNotFound
	}
	return &models.Project{ID: r.projectID, OwnerID: r.ownerID}, nil
}

func (r *stubRepo) CreateProfile(_ context.Context, _ *models.ProfileUpload) error {
	r.createCalls++
	return nil
}

func (r *stubRepo) ListProfilesByProject(_ context.Context, projectID uuid.UUID) ([]models.ProfileUpload, error) {
	if projectID != r.projectID {
		return nil, nil
	}
	return []models.ProfileUpload{{
		ID:        r.profileID,
		ProjectID: r.projectID,
		Name:      "cpu.pprof",
		Type:      "cpu",
		Samples:   42,
		// pprof 的 hotspots 含函数名 = 客户代码结构，正是本洞泄露的东西。
		Hotspots: `[{"function":"internal.SecretPricingAlgo","flat_samples":10}]`,
	}}, nil
}

func (r *stubRepo) FindProfile(_ context.Context, profileID, projectID uuid.UUID) (*models.ProfileUpload, error) {
	if profileID != r.profileID || projectID != r.projectID {
		return nil, gorm.ErrRecordNotFound
	}
	return &models.ProfileUpload{
		ID:        r.profileID,
		ProjectID: r.projectID,
		Name:      "cpu.pprof",
		Type:      "cpu",
		Samples:   42,
		Hotspots:  `[{"function":"internal.SecretPricingAlgo","flat_samples":10}]`,
	}, nil
}

func newFixture() (*Service, *stubRepo, uuid.UUID, uuid.UUID) {
	repo := &stubRepo{
		projectID: uuid.MustParse("f3a5cb5a-0000-0000-0000-000000000001"),
		ownerID:   uuid.MustParse("0a11ce00-0000-0000-0000-000000000001"), // 受害者（project 所有者）
		profileID: uuid.MustParse("b0b0b0b0-0000-0000-0000-000000000001"),
	}
	attacker := uuid.MustParse("a77ac4e2-0000-0000-0000-000000000001")
	return NewService(repo), repo, repo.ownerID, attacker
}

// TestListProfiles_CrossTenantDenied 是评审亲验那条攻击路径的直接回归：
// 攻击者用自己的合法身份，去列举他人 project 的 profile。
func TestListProfiles_CrossTenantDenied(t *testing.T) {
	svc, repo, _, attacker := newFixture()

	got, err := svc.ListProfiles(context.Background(), repo.projectID, attacker)

	if !errors.Is(err, ErrNotAuthorized) {
		t.Fatalf("攻击者列举他人 project 的 profile 必须被拒；got err=%v, profiles=%v", err, got)
	}
	if got != nil {
		t.Fatalf("拒绝路径绝不能带出任何数据；got %v", got)
	}
}

// TestGetHotspots_CrossTenantDenied：pprof hotspots 含函数名与调用热点 = 客户代码结构。
func TestGetHotspots_CrossTenantDenied(t *testing.T) {
	svc, repo, _, attacker := newFixture()

	got, err := svc.GetHotspots(context.Background(), repo.projectID, repo.profileID, attacker)

	if !errors.Is(err, ErrNotAuthorized) {
		t.Fatalf("攻击者读他人 pprof hotspots 必须被拒；got err=%v", err)
	}
	if got != nil {
		t.Fatalf("拒绝路径绝不能带出代码结构；got %+v", got)
	}
}

// TestUpload_CrossTenantDenied：Upload 同样无 owner 判定——攻击者可向他人 project
// 命名空间写入伪造 profile。这里额外断言**没有发生写库**，而不只是返回了错误。
func TestUpload_CrossTenantDenied(t *testing.T) {
	svc, repo, _, attacker := newFixture()

	_, err := svc.ParseAndStore(context.Background(), repo.projectID, attacker, "evil.pprof", bytes.NewReader(nil))

	if !errors.Is(err, ErrNotAuthorized) {
		t.Fatalf("攻击者向他人 project 写 profile 必须被拒；got err=%v", err)
	}
	if repo.createCalls != 0 {
		t.Fatalf("越权 Upload 必须在落库**之前**被拦下；CreateProfile 被调用了 %d 次", repo.createCalls)
	}
}

// TestOwner_StillWorks 是零功能损失的证明：加了授权之后，所有者自己的正常路径必须照旧。
// 安全修复不许把功能改坏——这条钉子防的是「用 403 一刀切」式的假修复。
func TestOwner_StillWorks(t *testing.T) {
	svc, repo, owner, _ := newFixture()
	ctx := context.Background()

	list, err := svc.ListProfiles(ctx, repo.projectID, owner)
	if err != nil {
		t.Fatalf("所有者列举自己的 profile 不该报错: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("所有者应看到 1 条 profile，实际 %d 条", len(list))
	}

	hot, err := svc.GetHotspots(ctx, repo.projectID, repo.profileID, owner)
	if err != nil {
		t.Fatalf("所有者读自己的 hotspots 不该报错: %v", err)
	}
	if len(hot.Hotspots) != 1 || hot.Hotspots[0].Function != "internal.SecretPricingAlgo" {
		t.Fatalf("所有者应拿到完整 hotspots；got %+v", hot.Hotspots)
	}
}

// TestUnknownProject_NotFound：不存在的 project 返回 ErrProjectNotFound。
// handler 层会把它与 ErrNotAuthorized **一并映射为 404**，使攻击者无法用状态码差异
// 枚举「某 project 是否存在」。
func TestUnknownProject_NotFound(t *testing.T) {
	svc, _, _, attacker := newFixture()

	_, err := svc.ListProfiles(context.Background(), uuid.New(), attacker)

	if !errors.Is(err, ErrProjectNotFound) {
		t.Fatalf("不存在的 project 应返回 ErrProjectNotFound；got %v", err)
	}
}

// TestZeroValueUser_Denied：authz.Can 的 fail-closed 语义——零值 subject 不得因为
// 「两个都没填」而意外匹配零值 owner。这条钉子防的是授权 choke point 被悄悄改坏。
func TestZeroValueUser_Denied(t *testing.T) {
	repo := &stubRepo{
		projectID: uuid.MustParse("f3a5cb5a-0000-0000-0000-000000000001"),
		ownerID:   uuid.Nil, // owner 未设置（脏数据）
		profileID: uuid.New(),
	}
	svc := NewService(repo)

	_, err := svc.ListProfiles(context.Background(), repo.projectID, uuid.Nil)

	if !errors.Is(err, ErrNotAuthorized) {
		t.Fatalf("零值 user + 零值 owner 必须 fail-closed 拒绝；got %v", err)
	}
}
