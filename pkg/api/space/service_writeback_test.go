package space

// 单测：Service.WriteBackDocumentMarkdown（双向绑定 Document→space 回写）。
//
// 验证（sqlite 可靠断言）：
//   - 内容变化 → 建新 revision（version_no 递增、最新内容更新）
//   - 非 owner → 静默跳过（不建 revision，返回 nil）
//
// 注：「相同内容 no-op（checksum 一致不建空 revision）」依赖 current_revision_id
// 解析，而 sqlite 不支持 revision PK 的 gen_random_uuid() 默认值，无法在此断言；
// 该 no-op 行为已由 Postgres 上的真实 API e2e 覆盖（04-verification）。
//
// 复用 service_promote_test.go 的 newPromoteTestDB / insertSpaceItemForPromote。
// task 202606051346-codeset-document-two-way-binding。

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func maxRevVersion(t *testing.T, db *gorm.DB, itemID uuid.UUID) int {
	t.Helper()
	var v int
	if err := db.Model(&models.ProjectSpaceRevision{}).
		Where("item_id = ?", itemID).
		Select("COALESCE(MAX(version_no), 0)").Scan(&v).Error; err != nil {
		t.Fatalf("max version: %v", err)
	}
	return v
}

func latestContent(t *testing.T, db *gorm.DB, itemID uuid.UUID) string {
	t.Helper()
	var rev models.ProjectSpaceRevision
	if err := db.Where("item_id = ?", itemID).Order("version_no DESC").First(&rev).Error; err != nil {
		t.Fatalf("load latest rev: %v", err)
	}
	return rev.ContentText
}

func TestWriteBackDocumentMarkdown(t *testing.T) {
	db := newPromoteTestDB(t)
	svc := &Service{repo: NewGormRepository(db)} // blobs=nil → 走 inline 回退
	owner := uuid.New()
	proj := uuid.New()
	itemID := uuid.New()
	insertSpaceItemForPromote(t, db, itemID, proj, owner, models.SpaceFileKindMarkdown)

	ctx := context.Background()

	// 1) 首次回写 → 建 v1，最新内容 = alpha
	if err := svc.WriteBackDocumentMarkdown(ctx, itemID, owner, "alpha", "t"); err != nil {
		t.Fatalf("writeback#1: %v", err)
	}
	if got := maxRevVersion(t, db, itemID); got != 1 {
		t.Fatalf("after first writeback version = %d, want 1", got)
	}
	if got := latestContent(t, db, itemID); got != "alpha" {
		t.Fatalf("content = %q, want alpha", got)
	}

	// 2) 内容变化 → 建 v2，最新内容 = beta
	if err := svc.WriteBackDocumentMarkdown(ctx, itemID, owner, "beta", "t"); err != nil {
		t.Fatalf("writeback#2: %v", err)
	}
	if got := maxRevVersion(t, db, itemID); got != 2 {
		t.Fatalf("after changed writeback version = %d, want 2", got)
	}
	if got := latestContent(t, db, itemID); got != "beta" {
		t.Fatalf("content = %q, want beta", got)
	}

	// 3) 非 owner 回写 → 静默跳过（version 不变，无错）
	if err := svc.WriteBackDocumentMarkdown(ctx, itemID, uuid.New(), "hijack", "t"); err != nil {
		t.Fatalf("writeback wrong-owner should be nil err: %v", err)
	}
	if got := maxRevVersion(t, db, itemID); got != 2 {
		t.Fatalf("after wrong-owner writeback version = %d, want 2 (skipped)", got)
	}
}
