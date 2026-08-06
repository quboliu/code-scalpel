package bootstrap

import (
	"fmt"
	"log/slog"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// publicCodyUserID 是访客 Cody 的固定内置账号 id（与 pkg/agent/cody.go 一致）。
const publicCodyUserID = "00000000-0000-0000-0000-0000000000a1"

// MigrateAccountSecurity 是 R2 + R9 的数据面落地（task 202607120521）。
//
// 加两列并**当场作废已部署环境里的硬编码凭证**：
//
//  1. users.is_system —— 标记平台内置账号。访客 Cody 账号的密码曾以明文常量
//     （"anonymous-public-password-2026"）写死在 pkg/agent/cody.go 里，评审已亲验：
//     任何读过源码的人都能登录它、读取全部访客会话、以「访客」身份持有资产。
//     **仅仅从源码里删掉那个常量是不够的**——已部署数据库里那行 bcrypt hash 仍然
//     对应着那个众所周知的明文口令。必须在这里轮换掉。
//
//  2. users.is_admin —— 平台管理员标记（R9）。6 条平台全局配置写入端点此前任何注册
//     用户都能打，其中 config/generation 写的是含 LLM API key 与 endpoint 的全局
//     runtime_configs。默认 false = fail-closed。
func MigrateAccountSecurity(db *gorm.DB) error {
	stmts := []string{
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false`,
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin  boolean NOT NULL DEFAULT false`,
		`CREATE INDEX IF NOT EXISTS idx_users_is_system ON users (is_system)`,
		`CREATE INDEX IF NOT EXISTS idx_users_is_admin  ON users (is_admin)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return fmt.Errorf("account security migration failed on %q: %w", stmt, err)
		}
	}

	// —— 轮换访客 Cody 账号的口令哈希（R2 的数据面部分）。
	//
	// 置为随机生成后**立即丢弃**的哨兵：结构上是合法 bcrypt hash，但世上没有任何人
	// （包括本进程）知道能匹配它的口令。配合 auth.Service.Login 的 is_system 拒绝，
	// 两道锁独立生效。
	sentinel, err := agent.SystemAccountSentinelHash()
	if err != nil {
		return fmt.Errorf("generate sentinel hash for public Cody account: %w", err)
	}

	res := db.Exec(
		`UPDATE users SET password_hash = ?, is_system = true WHERE id = ?`,
		sentinel, publicCodyUserID,
	)
	if res.Error != nil {
		return fmt.Errorf("rotate public Cody credential: %w", res.Error)
	}
	if res.RowsAffected > 0 {
		slog.Info("R2: 访客 Cody 内置账号的硬编码口令已轮换为随机丢弃哨兵，且标记为 is_system（不可登录）",
			"user_id", publicCodyUserID)
	}

	// 平台系统账号（builtin 资产的属主）也标记为 system。
	// 它建号时用的就是「随机口令即弃」，无需轮换；这里只是补上 Login 层那道锁。
	if err := db.Exec(
		`UPDATE users SET is_system = true WHERE email = ?`,
		"platform@codescalpel.local",
	).Error; err != nil {
		return fmt.Errorf("mark platform account as system: %w", err)
	}

	return nil
}

// GrantPlatformAdmins 按 config 的 ADMIN_EMAILS 幂等对账 users.is_admin（R9）。
//
// **双向**对账：名单内的置 true，名单外的一律置 false。收回同样生效——否则有人手工
// 改库提权后就永远查不出来了。
//
// adminEmails 为空 = 平台没有任何管理员 = 6 条全局配置端点对所有人 403。这是故意的
// fail-closed 默认值，见 config.ServerConfig.AdminEmails 的注释。
func GrantPlatformAdmins(db *gorm.DB, adminEmails []string) error {
	normalized := make([]string, 0, len(adminEmails))
	for _, e := range adminEmails {
		if e = strings.ToLower(strings.TrimSpace(e)); e != "" {
			normalized = append(normalized, e)
		}
	}

	if len(normalized) == 0 {
		// 收回所有 admin：没有名单 = 没有管理员。
		if err := db.Exec(`UPDATE users SET is_admin = false WHERE is_admin = true`).Error; err != nil {
			return fmt.Errorf("revoke platform admins: %w", err)
		}
		slog.Warn("ADMIN_EMAILS 未配置：平台无任何管理员，6 条全局配置写入端点将对所有人返回 403。" +
			"这是 fail-closed 默认值；如需管理能力，请设置 ADMIN_EMAILS。")
		return nil
	}

	// 名单外的一律收回。
	if err := db.Exec(
		`UPDATE users SET is_admin = false WHERE is_admin = true AND LOWER(email) NOT IN (?)`,
		normalized,
	).Error; err != nil {
		return fmt.Errorf("revoke non-listed platform admins: %w", err)
	}

	// 名单内的授予。system 账号永远不得成为 admin。
	res := db.Exec(
		`UPDATE users SET is_admin = true WHERE LOWER(email) IN (?) AND is_system = false`,
		normalized,
	)
	if res.Error != nil {
		return fmt.Errorf("grant platform admins: %w", res.Error)
	}

	slog.Info("平台管理员已对账", "configured", len(normalized), "granted", res.RowsAffected)
	if res.RowsAffected == 0 {
		slog.Warn("ADMIN_EMAILS 配置了，但没有匹配到任何已注册用户——这些邮箱还没注册账号？",
			"emails", normalized)
	}
	return nil
}
