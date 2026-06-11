// Package assetcore 承载 M1「统一资产内核」的一次性数据迁移框架。
//
// 设计目标（见 ADR 0019 第四章）：
//   - 有序迁移步骤注册表：每个步骤在独立文件经 init() 注册，避免后续切片在共享
//     文件上冲突；步骤携带显式 Order，注册顺序无关，排序确定。
//   - 事务执行器：逐步骤开独立事务执行，任一步骤失败或对等断言不过 → 整步回滚并
//     返回错误（fail-closed，server 拒绝启动，不带病服务）。
//   - 幂等：已完成步骤记入 assetcore_migrations 表，重跑直接跳过；步骤自身也须保证
//     幂等语义（即便记录表被清空，重跑也不破坏数据）。
//   - 对等断言助手：供各步骤复用，断言失败返回带细节的 error。
package assetcore

import (
	"fmt"
	"sort"
	"sync"
	"time"

	"gorm.io/gorm"
)

// Step 是一个有序迁移步骤。Run 在独立事务内执行；返回 error 即触发回滚。
type Step struct {
	// Order 决定执行顺序（升序）；同序按 Name 字典序，保证与 init 顺序无关的确定性。
	Order int
	// Name 是步骤的稳定唯一标识，作为 assetcore_migrations 表的幂等键。
	Name string
	// Run 执行步骤逻辑，所有读写必须走传入的 tx。
	Run func(tx *gorm.DB) error
}

var (
	registryMu sync.Mutex
	registry   []Step
)

// Register 在 init() 中登记一个迁移步骤。重复 Name 直接 panic（编程错误，越早暴露越好）。
func Register(step Step) {
	registryMu.Lock()
	defer registryMu.Unlock()
	for _, s := range registry {
		if s.Name == step.Name {
			panic(fmt.Sprintf("assetcore: duplicate migration step name %q", step.Name))
		}
	}
	if step.Run == nil {
		panic(fmt.Sprintf("assetcore: migration step %q has nil Run", step.Name))
	}
	registry = append(registry, step)
}

// orderedSteps 返回按 (Order, Name) 升序排序的步骤副本。
func orderedSteps() []Step {
	registryMu.Lock()
	out := make([]Step, len(registry))
	copy(out, registry)
	registryMu.Unlock()
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Order != out[j].Order {
			return out[i].Order < out[j].Order
		}
		return out[i].Name < out[j].Name
	})
	return out
}

// migrationRecord 是 assetcore_migrations 记录表行，标记已完成的步骤。
type migrationRecord struct {
	Name      string    `gorm:"column:name;primaryKey;size:191"`
	AppliedAt time.Time `gorm:"column:applied_at;autoCreateTime"`
}

// TableName 固定记录表名。
func (migrationRecord) TableName() string { return "assetcore_migrations" }

// Run 执行全部已注册步骤（按 init 注册的全局注册表，排序确定）。
func Run(db *gorm.DB) error {
	return runSteps(db, orderedSteps())
}

// runSteps 是执行器内核：确保记录表存在，再逐步骤：已记录则跳过；否则开事务执行
// step.Run + 写记录，任一失败回滚并返回。抽出以便测试传入自定义步骤集。
func runSteps(db *gorm.DB, steps []Step) error {
	if err := db.AutoMigrate(&migrationRecord{}); err != nil {
		return fmt.Errorf("assetcore: ensure migrations table: %w", err)
	}

	for _, step := range steps {
		var count int64
		if err := db.Model(&migrationRecord{}).Where("name = ?", step.Name).Count(&count).Error; err != nil {
			return fmt.Errorf("assetcore: check step %q applied: %w", step.Name, err)
		}
		if count > 0 {
			continue
		}

		err := db.Transaction(func(tx *gorm.DB) error {
			if err := step.Run(tx); err != nil {
				return err
			}
			return tx.Create(&migrationRecord{Name: step.Name}).Error
		})
		if err != nil {
			return fmt.Errorf("assetcore: step %q failed: %w", step.Name, err)
		}
	}
	return nil
}
