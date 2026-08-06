package maptile

import (
	"context"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

func newStoreTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.AutoMigrate(&models.GraphMapTile{}, &models.GraphMapManifest{}, &models.GraphMapVersion{}); err != nil {
		t.Fatalf("automigrate: %v", err)
	}
	return db
}

func sampleOutput(version string, cells [][2]int32) *BuildOutput {
	out := &BuildOutput{
		Manifest: &mapv1.MapManifest{
			LayoutVersion:  version,
			Lods:           []int32{0, 1, 2},
			NodeCount:      10,
			FileCount:      4,
			CommunityCount: 2,
			LowClarity:     &mapv1.LowClarityLayer{Containers: &mapv1.ContainerColumns{Id: []string{"c0000"}}},
		},
	}
	for _, c := range cells {
		out.Tiles = append(out.Tiles, &mapv1.MapTile{
			LayoutVersion: version,
			Lod:           LODBlock,
			CellX:         c[0],
			CellY:         c[1],
			Cards:         &mapv1.CardColumns{Id: []string{"f1"}},
		})
	}
	return out
}

func countRows(t *testing.T, db *gorm.DB, model interface{}) int64 {
	t.Helper()
	var n int64
	if err := db.Model(model).Count(&n).Error; err != nil {
		t.Fatalf("count: %v", err)
	}
	return n
}

func TestStoreSaveAndRead(t *testing.T) {
	db := newStoreTestDB(t)
	store := NewStore(db)
	ctx := context.Background()
	pid := uuid.New()

	out := sampleOutput("v1", [][2]int32{{0, 0}, {1, 0}, {2, 3}})
	if err := store.SaveBuild(ctx, pid, out); err != nil {
		t.Fatalf("SaveBuild: %v", err)
	}

	// 活跃版本指针。
	v, err := store.ActiveVersion(ctx, pid)
	if err != nil || v != "v1" {
		t.Fatalf("ActiveVersion = %q, %v", v, err)
	}

	// manifest 解码。
	m, mv, err := store.GetManifest(ctx, pid)
	if err != nil {
		t.Fatalf("GetManifest: %v", err)
	}
	if mv != "v1" || m.GetNodeCount() != 10 || len(m.GetLowClarity().GetContainers().GetId()) != 1 {
		t.Fatalf("manifest mismatch: v=%q node=%d", mv, m.GetNodeCount())
	}

	// 批量取瓦片：取两个存在 + 一个缺失。
	raw, tv, err := store.GetTiles(ctx, pid, []CellRef{
		{LOD: LODBlock, CellX: 0, CellY: 0},
		{LOD: LODBlock, CellX: 2, CellY: 3},
		{LOD: LODBlock, CellX: 9, CellY: 9},
	})
	if err != nil {
		t.Fatalf("GetTiles: %v", err)
	}
	if tv != "v1" || len(raw) != 2 {
		t.Fatalf("GetTiles got %d tiles, version %q", len(raw), tv)
	}
}

func TestStoreAtomicVersionSwitchAndRecycle(t *testing.T) {
	db := newStoreTestDB(t)
	store := NewStore(db)
	ctx := context.Background()
	pid := uuid.New()

	if err := store.SaveBuild(ctx, pid, sampleOutput("v1", [][2]int32{{0, 0}, {1, 1}})); err != nil {
		t.Fatalf("save v1: %v", err)
	}
	if got := countRows(t, db, &models.GraphMapTile{}); got != 2 {
		t.Fatalf("v1 tiles = %d", got)
	}

	// 第二版瓦片数不同：切版本后旧版必须被回收，只剩新版。
	if err := store.SaveBuild(ctx, pid, sampleOutput("v2", [][2]int32{{5, 5}, {6, 6}, {7, 7}})); err != nil {
		t.Fatalf("save v2: %v", err)
	}

	v, _ := store.ActiveVersion(ctx, pid)
	if v != "v2" {
		t.Fatalf("active version = %q, want v2", v)
	}
	if got := countRows(t, db, &models.GraphMapTile{}); got != 3 {
		t.Fatalf("after switch tiles = %d, want 3 (old v1 recycled)", got)
	}
	if got := countRows(t, db, &models.GraphMapManifest{}); got != 1 {
		t.Fatalf("after switch manifests = %d, want 1", got)
	}

	// 取旧版本 cell 应取不到（已不是活跃版本且已回收）。
	raw, _, err := store.GetTiles(ctx, pid, []CellRef{{LOD: LODBlock, CellX: 0, CellY: 0}})
	if err != nil {
		t.Fatalf("GetTiles: %v", err)
	}
	if len(raw) != 0 {
		t.Fatalf("old version tile still served: %d", len(raw))
	}
}

func TestStoreNoMapReturnsEmpty(t *testing.T) {
	db := newStoreTestDB(t)
	store := NewStore(db)
	ctx := context.Background()
	m, v, err := store.GetManifest(ctx, uuid.New())
	if err != nil {
		t.Fatalf("GetManifest: %v", err)
	}
	if m != nil || v != "" {
		t.Fatalf("expected empty, got m=%v v=%q", m, v)
	}
}
