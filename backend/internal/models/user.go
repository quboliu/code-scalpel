// Package models defines GORM database models.
package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// User represents a registered user in the system.
type User struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Email        string    `gorm:"uniqueIndex;not null;size:255" json:"email"`
	PasswordHash string    `gorm:"not null;size:255" json:"-"`
	DisplayName  string    `gorm:"not null;size:255" json:"display_name"`

	// IsSystem 标记平台内置账号（如访客 Cody 的 anonymous@public.local）。
	//
	// task 202607120521 / 评审 R2：该账号的密码曾以**明文常量**硬编码在
	// pkg/agent/cody.go 里，任何读过源码的人都能登录它、读取全部访客会话。
	// 根本解不是「换个密码」——那样下一个内置账号还会重蹈覆辙——而是让内置账号
	// **从构造上不可登录**：PasswordHash 置随机丢弃哨兵（非合法 bcrypt hash），
	// 且 auth.Service.Login 见 IsSystem 一律拒绝。两道锁，缺一不可。
	IsSystem bool `gorm:"not null;default:false;index" json:"-"`

	// IsAdmin 标记平台管理员。
	//
	// task 202607120521 / R9（授权门新发现，第五版评审未报）：
	// PUT /agent/flags、/agent/provider-bindings、/agent/tool-routes 变更的是
	// **进程全局**的 agent 状态（LLM provider 绑定、feature flag、工具路由），影响全
	// 平台所有用户——但它们只挂了 authMiddleware，**任何注册用户都能打**。前端
	// /tack/llm 页面对所有登录用户开放，坐实了这条路径。
	//
	// 系统此前没有任何特权概念，这是补上的那个。默认 false（fail-closed）；授予走
	// config 的 ADMIN_EMAILS，在 bootstrap 幂等对账。
	IsAdmin bool `gorm:"not null;default:false;index" json:"-"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	// Associations
	Projects []Project `gorm:"foreignKey:OwnerID" json:"-"`
}

// TableName returns the table name for User model.
func (User) TableName() string {
	return "users"
}
