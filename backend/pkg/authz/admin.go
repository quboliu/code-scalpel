package authz

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// AdminChecker 报告某个用户是否是平台管理员。
//
// 为什么需要它（task 202607120521 / R9，**授权路由门发现，第五版评审未报**）：
//
// PUT /agent/flags、PUT /agent/provider-bindings、PUT /agent/tool-routes 变更的是
// **进程全局**的 agent 状态——LLM provider 绑定、feature flag、工具路由——一改影响
// 全平台所有用户。但这三条路由此前只挂了 authMiddleware，**任何注册用户都能打**；
// 前端 /tack/llm 页面对所有登录用户开放，坐实了这条路径可达。
//
// 系统此前没有任何特权概念——不是「admin 判定写错了」，而是压根没有 admin。这里补上。
//
// 这是授权门（pkg/api/authz_route_gate_test.go）交出的第一个新洞：评审的五路人工扫描
// 漏了它，门在第一天就系统性地捞了出来。这正是「机制优于补丁」的价值所在。
type AdminChecker interface {
	IsAdmin(ctx context.Context, userID uuid.UUID) bool
}

// GormAdminChecker 按 users.is_admin 判定，**fail-closed**：查不到、出错、零值 user
// 一律不是 admin。
type GormAdminChecker struct {
	db *gorm.DB
}

// NewGormAdminChecker 构造一个基于数据库的 admin 判定器。
func NewGormAdminChecker(db *gorm.DB) *GormAdminChecker {
	return &GormAdminChecker{db: db}
}

// IsAdmin 报告 userID 是否是平台管理员。
//
// 每次特权操作查一次库：这类操作极少（改平台配置），不值得为它引入缓存或把 is_admin
// 塞进 JWT——塞进 JWT 反而会让「撤销管理员权限」重新变成一件不能立即生效的事，
// 正是 R4 刚刚修好的那类毛病。
func (c *GormAdminChecker) IsAdmin(ctx context.Context, userID uuid.UUID) bool {
	if c == nil || c.db == nil || userID == uuid.Nil {
		return false
	}
	var user models.User
	if err := c.db.WithContext(ctx).
		Select("is_admin").
		First(&user, "id = ?", userID).Error; err != nil {
		return false
	}
	return user.IsAdmin
}
