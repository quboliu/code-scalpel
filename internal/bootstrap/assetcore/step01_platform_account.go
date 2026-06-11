package assetcore

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"sync"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// PlatformAccountEmail 是平台系统账户的固定 email，作为创建/查找的幂等键。
// 该账户持有所有 builtin 资产（ADR 0019：废除 owner_id NULL 表示 builtin 的语义，
// 改为 builtin = public + 平台账户持有）。账户不可登录（随机强密码，无人持有明文）。
const PlatformAccountEmail = "platform@codescalpel.local"

// PlatformAccountDisplayName 平台账户展示名。
const PlatformAccountDisplayName = "Code Scalpel Platform"

func init() {
	Register(Step{
		Order: 1,
		Name:  "01-platform-account",
		Run:   stepCreatePlatformAccount,
	})
}

// stepCreatePlatformAccount 幂等创建平台系统账户（按 email 幂等）。
func stepCreatePlatformAccount(tx *gorm.DB) error {
	var user models.User
	err := tx.Where("email = ?", PlatformAccountEmail).First(&user).Error
	if err == nil {
		return nil // 已存在，幂等返回
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return fmt.Errorf("lookup platform account: %w", err)
	}

	// 32 字节随机密码 → base64，bcrypt 存储。无人持有明文，账户仅作资产属主，不可登录。
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return fmt.Errorf("generate platform account password: %w", err)
	}
	hashed, err := bcrypt.GenerateFromPassword([]byte(base64.StdEncoding.EncodeToString(raw)), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash platform account password: %w", err)
	}

	user = models.User{
		Email:        PlatformAccountEmail,
		PasswordHash: string(hashed),
		DisplayName:  PlatformAccountDisplayName,
	}
	if err := tx.Create(&user).Error; err != nil {
		return fmt.Errorf("create platform account: %w", err)
	}
	return nil
}

var (
	platformIDMu    sync.RWMutex
	platformIDCache = map[*gorm.DB]uuid.UUID{} // 按 db 实例缓存，避免测试多 DB 串味
)

// PlatformOwnerID 返回平台系统账户 id，带按 db 实例的缓存。供全库统一获取 builtin
// 资产属主。账户必须已由 01-platform-account 步骤创建，否则返回错误（fail-closed）。
func PlatformOwnerID(db *gorm.DB) (uuid.UUID, error) {
	platformIDMu.RLock()
	id, ok := platformIDCache[db]
	platformIDMu.RUnlock()
	if ok && id != uuid.Nil {
		return id, nil
	}

	var user models.User
	if err := db.Where("email = ?", PlatformAccountEmail).First(&user).Error; err != nil {
		return uuid.Nil, fmt.Errorf("assetcore: platform account not found (migration not run?): %w", err)
	}

	platformIDMu.Lock()
	platformIDCache[db] = user.ID
	platformIDMu.Unlock()
	return user.ID, nil
}

// resetPlatformOwnerCache 清空缓存，仅供测试在重建 DB 后调用。
func resetPlatformOwnerCache() {
	platformIDMu.Lock()
	platformIDCache = map[*gorm.DB]uuid.UUID{}
	platformIDMu.Unlock()
}
