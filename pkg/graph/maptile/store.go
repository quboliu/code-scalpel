package maptile

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"google.golang.org/protobuf/proto"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	mapv1 "github.com/quboliu/code-scalpel/backend/proto/map/v1"
)

// Store 是地图瓦片的 PG 持久化（D6）。负责整套瓦片 + manifest 的原子落盘 + 版本切换
// + 旧版回收，以及分发读取。
type Store struct {
	db *gorm.DB
}

// NewStore 构造瓦片存储。
func NewStore(db *gorm.DB) *Store { return &Store{db: db} }

// tileWriteBatch 是批量写瓦片的批大小（瓦片数本身有网格上限，分批仅防超大 SQL）。
const tileWriteBatch = 200

// SaveBuild 把一次产线产物（manifest + 全套瓦片）原子落盘：写新版本的 manifest 与
// 瓦片，再在同一事务里把活跃版本指针切到新版本并回收该项目所有其他版本的瓦片/manifest。
// 切换前旧版本对读路径仍可见（读走 active 指针），切换瞬间原子生效。
func (s *Store) SaveBuild(ctx context.Context, projectID uuid.UUID, out *BuildOutput) error {
	if s == nil || s.db == nil {
		return fmt.Errorf("maptile store: nil db")
	}
	if out == nil || out.Manifest == nil {
		return fmt.Errorf("maptile store: nil build output")
	}
	version := out.Manifest.GetLayoutVersion()
	if version == "" {
		return fmt.Errorf("maptile store: empty layout version")
	}

	manifestBytes, err := proto.Marshal(out.Manifest)
	if err != nil {
		return fmt.Errorf("marshal manifest: %w", err)
	}

	tileRows := make([]models.GraphMapTile, 0, len(out.Tiles))
	for _, t := range out.Tiles {
		payload, err := proto.Marshal(t)
		if err != nil {
			return fmt.Errorf("marshal tile lod=%d cell=%d,%d: %w", t.GetLod(), t.GetCellX(), t.GetCellY(), err)
		}
		tileRows = append(tileRows, models.GraphMapTile{
			ProjectID:     projectID,
			LayoutVersion: version,
			LOD:           t.GetLod(),
			CellX:         t.GetCellX(),
			CellY:         t.GetCellY(),
			Payload:       payload,
		})
	}

	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// 1. manifest（同版本幂等 upsert）。
		manifest := models.GraphMapManifest{
			ProjectID:      projectID,
			LayoutVersion:  version,
			Payload:        manifestBytes,
			NodeCount:      out.Manifest.GetNodeCount(),
			FileCount:      out.Manifest.GetFileCount(),
			CommunityCount: out.Manifest.GetCommunityCount(),
		}
		if err := tx.Clauses(clause.OnConflict{UpdateAll: true}).Create(&manifest).Error; err != nil {
			return fmt.Errorf("save manifest: %w", err)
		}

		// 2. 先清掉同版本残留瓦片（重产幂等），再批量写。
		if err := tx.Where("project_id = ? AND layout_version = ?", projectID, version).
			Delete(&models.GraphMapTile{}).Error; err != nil {
			return fmt.Errorf("clear same-version tiles: %w", err)
		}
		if len(tileRows) > 0 {
			if err := tx.CreateInBatches(tileRows, tileWriteBatch).Error; err != nil {
				return fmt.Errorf("save tiles: %w", err)
			}
		}

		// 3. 原子切版本指针。
		ptr := models.GraphMapVersion{ProjectID: projectID, ActiveVersion: version}
		if err := tx.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "project_id"}},
			DoUpdates: clause.AssignmentColumns([]string{"active_version", "updated_at"}),
		}).Create(&ptr).Error; err != nil {
			return fmt.Errorf("switch active version: %w", err)
		}

		// 4. 回收旧版本瓦片/manifest。
		if err := tx.Where("project_id = ? AND layout_version <> ?", projectID, version).
			Delete(&models.GraphMapTile{}).Error; err != nil {
			return fmt.Errorf("recycle old tiles: %w", err)
		}
		if err := tx.Where("project_id = ? AND layout_version <> ?", projectID, version).
			Delete(&models.GraphMapManifest{}).Error; err != nil {
			return fmt.Errorf("recycle old manifests: %w", err)
		}
		return nil
	})
}

// ActiveVersion 返回项目当前活跃地图版本，无则空字符串。
func (s *Store) ActiveVersion(ctx context.Context, projectID uuid.UUID) (string, error) {
	var ptr models.GraphMapVersion
	err := s.db.WithContext(ctx).First(&ptr, "project_id = ?", projectID).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return "", nil
		}
		return "", err
	}
	return ptr.ActiveVersion, nil
}

// GetManifest 返回当前活跃版本的 manifest（已解码）+ 版本号。无地图时返回 (nil, "", nil)。
func (s *Store) GetManifest(ctx context.Context, projectID uuid.UUID) (*mapv1.MapManifest, string, error) {
	version, err := s.ActiveVersion(ctx, projectID)
	if err != nil {
		return nil, "", err
	}
	if version == "" {
		return nil, "", nil
	}
	var row models.GraphMapManifest
	err = s.db.WithContext(ctx).First(&row, "project_id = ? AND layout_version = ?", projectID, version).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, "", nil
		}
		return nil, "", err
	}
	m := &mapv1.MapManifest{}
	if err := proto.Unmarshal(row.Payload, m); err != nil {
		return nil, "", fmt.Errorf("unmarshal manifest: %w", err)
	}
	return m, version, nil
}

// CellRef 是一次批量取瓦片的坐标。
type CellRef struct {
	LOD   int32
	CellX int32
	CellY int32
}

// GetTiles 批量取活跃版本下指定 cell 的瓦片（原始 bytea，避免反复编解码）。
// 返回的 map key 为 CellRef，缺失的 cell 不在 map 中。第二返回值为活跃版本号。
func (s *Store) GetTiles(ctx context.Context, projectID uuid.UUID, refs []CellRef) (map[CellRef][]byte, string, error) {
	version, err := s.ActiveVersion(ctx, projectID)
	if err != nil {
		return nil, "", err
	}
	if version == "" || len(refs) == 0 {
		return map[CellRef][]byte{}, version, nil
	}
	// 组装 (lod,cell_x,cell_y) IN (...) 条件。
	tuples := make([][]interface{}, 0, len(refs))
	for _, r := range refs {
		tuples = append(tuples, []interface{}{r.LOD, r.CellX, r.CellY})
	}
	var rows []models.GraphMapTile
	err = s.db.WithContext(ctx).
		Where("project_id = ? AND layout_version = ?", projectID, version).
		Where("(lod, cell_x, cell_y) IN ?", tuples).
		Find(&rows).Error
	if err != nil {
		return nil, "", err
	}
	out := make(map[CellRef][]byte, len(rows))
	for i := range rows {
		out[CellRef{LOD: rows[i].LOD, CellX: rows[i].CellX, CellY: rows[i].CellY}] = rows[i].Payload
	}
	return out, version, nil
}
