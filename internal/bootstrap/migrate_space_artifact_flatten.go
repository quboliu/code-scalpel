package bootstrap

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"path"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	"gorm.io/gorm"
)

// MigrateSpaceArtifactFlatten 把历史默认产物从 UUID 嵌套路径迁到平铺可读路径
// （task 202607050629-space-studio-unify）：
//
//	artifacts/<source_job UUID>/lexicon/lexicon.md → artifacts/lexicon.md
//	artifacts/<source_job UUID>/profile/project-profile.md → artifacts/project-profile.md
//	artifacts/<source_job UUID>/diagram/architecture-overview.mmd → artifacts/architecture-overview.mmd
//
// 同名多 run 按更新时间升序归档为 <stem>.v<N>.<ext>（v1 最旧），最新拿 canonical
// 干净名——与 worker 发布侧的归档轮替语义一致。改名复用 space Service.RenameItem
// （仅改 path/parent/ltree，不动内容与 item id）；清空的 UUID 目录整棵删除；
// artifact_runs.artifact_meta 里的 files.*.path 快照按 space_item_id 对账改写。
//
// 幂等可重入：旧三层形状迁完后不再匹配；meta 改写收敛后无变更。
func MigrateSpaceArtifactFlatten(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("space artifact flatten migration database is not configured")
	}
	if !db.Migrator().HasTable("project_space_items") {
		return nil
	}

	ctx := context.Background()
	candidates, err := loadFlattenCandidates(ctx, db)
	if err != nil {
		return fmt.Errorf("load flatten candidates: %w", err)
	}
	if len(candidates) > 0 {
		if err := executeFlattenRenames(ctx, db, candidates); err != nil {
			return err
		}
	}
	if db.Migrator().HasTable("artifact_runs") {
		if err := rewriteArtifactMetaPaths(ctx, db); err != nil {
			return fmt.Errorf("rewrite artifact_meta paths: %w", err)
		}
	}
	return nil
}

// legacyArtifactPathRe 匹配旧三层产物形状；kind 限定为产物三轨，避免误伤
// 用户自建的 artifacts/ 下多层目录。
var legacyArtifactPathRe = regexp.MustCompile(`^artifacts/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/(lexicon|profile|diagram)/([^/]+)$`)

type flattenCandidate struct {
	ID        uuid.UUID
	ProjectID uuid.UUID
	Path      string
	UpdatedAt time.Time
}

type flattenRename struct {
	ProjectID uuid.UUID
	FromPath  string
	ToPath    string
}

func loadFlattenCandidates(ctx context.Context, db *gorm.DB) ([]flattenCandidate, error) {
	var rows []flattenCandidate
	if err := db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
		Select("id", "project_id", "path", "updated_at").
		Where("deleted_at IS NULL AND item_type = ? AND path LIKE ?", models.SpaceItemTypeFile, "artifacts/%/%/%").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	matched := rows[:0]
	for _, row := range rows {
		if legacyArtifactPathRe.MatchString(row.Path) {
			matched = append(matched, row)
		}
	}
	return matched, nil
}

// planFlattenRenames 是纯函数规划器：按 (project, 文件名) 分组，更新时间升序，
// 最新一条拿 canonical 干净名，其余按序归档 v1..vN-1。若 canonical 已被组外
// 占用（canonicalTaken，如迁移前 worker 已按新方案发布过），全组都进归档位。
func planFlattenRenames(candidates []flattenCandidate, canonicalTaken map[string]bool) []flattenRename {
	type groupKey struct {
		project  uuid.UUID
		filename string
	}
	groups := make(map[groupKey][]flattenCandidate)
	for _, c := range candidates {
		filename := path.Base(c.Path)
		key := groupKey{project: c.ProjectID, filename: filename}
		groups[key] = append(groups[key], c)
	}
	keys := make([]groupKey, 0, len(groups))
	for k := range groups {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if keys[i].project != keys[j].project {
			return keys[i].project.String() < keys[j].project.String()
		}
		return keys[i].filename < keys[j].filename
	})

	var plan []flattenRename
	for _, key := range keys {
		group := groups[key]
		sort.Slice(group, func(i, j int) bool { return group[i].UpdatedAt.Before(group[j].UpdatedAt) })
		canonical := path.Join("artifacts", key.filename)
		ext := path.Ext(key.filename)
		stem := strings.TrimSuffix(canonical, ext)
		taken := canonicalTaken[key.project.String()+"|"+canonical]
		for i, c := range group {
			target := canonical
			isNewest := i == len(group)-1
			if taken || !isNewest {
				target = fmt.Sprintf("%s.v%d%s", stem, i+1, ext)
			}
			plan = append(plan, flattenRename{ProjectID: c.ProjectID, FromPath: c.Path, ToPath: target})
		}
	}
	return plan
}

func executeFlattenRenames(ctx context.Context, db *gorm.DB, candidates []flattenCandidate) error {
	// canonical 占位检查：目标干净名已存在（且不在候选集内）时全组走归档位。
	canonicalTaken := make(map[string]bool)
	candidatePaths := make(map[string]bool, len(candidates))
	for _, c := range candidates {
		candidatePaths[c.ProjectID.String()+"|"+c.Path] = true
	}
	filenames := make(map[string]bool)
	for _, c := range candidates {
		filenames[path.Base(c.Path)] = true
	}
	for filename := range filenames {
		canonical := path.Join("artifacts", filename)
		var rows []flattenCandidate
		if err := db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
			Select("id", "project_id", "path").
			Where("deleted_at IS NULL AND path = ?", canonical).
			Find(&rows).Error; err != nil {
			return err
		}
		for _, row := range rows {
			canonicalTaken[row.ProjectID.String()+"|"+canonical] = true
		}
	}

	plan := planFlattenRenames(candidates, canonicalTaken)

	svc := spaceapi.NewService(spaceapi.NewGormRepository(db), nil, nil)
	owners := make(map[uuid.UUID]uuid.UUID)
	legacyDirs := make(map[uuid.UUID]map[string]bool)
	renamed := 0
	for _, op := range plan {
		ownerID, ok := owners[op.ProjectID]
		if !ok {
			var project models.Project
			if err := db.WithContext(ctx).Select("owner_id").First(&project, "id = ?", op.ProjectID).Error; err != nil {
				slog.Warn("MigrateSpaceArtifactFlatten: project owner missing, skip", "project", op.ProjectID, "path", op.FromPath)
				continue
			}
			ownerID = project.OwnerID
			owners[op.ProjectID] = ownerID
		}
		if err := renameWithFallback(ctx, db, svc, op, ownerID); err != nil {
			return fmt.Errorf("flatten %s -> %s: %w", op.FromPath, op.ToPath, err)
		}
		renamed++
		if parts := strings.SplitN(op.FromPath, "/", 3); len(parts) == 3 {
			root := parts[0] + "/" + parts[1] // artifacts/<uuid>
			if legacyDirs[op.ProjectID] == nil {
				legacyDirs[op.ProjectID] = make(map[string]bool)
			}
			legacyDirs[op.ProjectID][root] = true
		}
	}

	// 清空的 UUID 目录整棵删除（先确认无存活文件残留）。
	removedDirs := 0
	for projectID, dirs := range legacyDirs {
		ownerID := owners[projectID]
		for dir := range dirs {
			var fileCount int64
			if err := db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
				Where("project_id = ? AND deleted_at IS NULL AND item_type = ? AND path LIKE ?",
					projectID, models.SpaceItemTypeFile, dir+"/%").
				Count(&fileCount).Error; err != nil {
				return err
			}
			if fileCount > 0 {
				slog.Warn("MigrateSpaceArtifactFlatten: legacy dir still has files, keep", "dir", dir, "files", fileCount)
				continue
			}
			if _, err := svc.DeleteItem(ctx, projectID, ownerID, dir, nil); err != nil {
				if errors.Is(err, spaceapi.ErrItemNotFound) {
					continue
				}
				return fmt.Errorf("remove legacy dir %s: %w", dir, err)
			}
			removedDirs++
		}
	}
	slog.Info("MigrateSpaceArtifactFlatten: legacy artifacts flattened",
		"renamed", renamed, "removed_dirs", removedDirs, "projects", len(legacyDirs))
	return nil
}

// renameWithFallback 目标被占时顺延到下一个空闲归档位（防半程重跑撞名）。
func renameWithFallback(ctx context.Context, db *gorm.DB, svc *spaceapi.Service, op flattenRename, ownerID uuid.UUID) error {
	target := op.ToPath
	for attempt := 0; attempt < 50; attempt++ {
		_, _, err := svc.RenameItem(ctx, op.ProjectID, ownerID, spaceapi.RenameItemRequest{
			FromPath: op.FromPath,
			ToPath:   target,
		})
		if err == nil {
			return nil
		}
		if !errors.Is(err, spaceapi.ErrSpaceTargetExists) {
			return err
		}
		// 目标被占 → 从当前库里取下一个空闲 vN 顺延。
		next, err2 := nextFreeArchiveSlot(ctx, db, op.ProjectID, canonicalNameOf(op.ToPath))
		if err2 != nil {
			return err2
		}
		target = next
	}
	return fmt.Errorf("no free archive slot for %s", op.FromPath)
}

var archiveSuffixRe = regexp.MustCompile(`^(.*)\.v(\d+)(\.[^./]+)$`)

// canonicalNameOf 把可能带 .v<N> 的目标还原为干净名（用于顺延时的槽位计算）。
func canonicalNameOf(target string) string {
	if m := archiveSuffixRe.FindStringSubmatch(target); m != nil {
		return m[1] + m[3]
	}
	return target
}

func nextFreeArchiveSlot(ctx context.Context, db *gorm.DB, projectID uuid.UUID, canonical string) (string, error) {
	ext := path.Ext(canonical)
	stem := strings.TrimSuffix(canonical, ext)
	var paths []string
	if err := db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
		Where("project_id = ? AND deleted_at IS NULL AND path LIKE ?", projectID, stem+".v%"+ext).
		Pluck("path", &paths).Error; err != nil {
		return "", err
	}
	maxN := 0
	for _, p := range paths {
		if m := archiveSuffixRe.FindStringSubmatch(p); m != nil {
			var n int
			if _, err := fmt.Sscanf(m[2], "%d", &n); err == nil && n > maxN {
				maxN = n
			}
		}
	}
	return fmt.Sprintf("%s.v%d%s", stem, maxN+1, ext), nil
}

// rewriteArtifactMetaPaths 把 artifact_runs.artifact_meta 里 files.*.path 的
// 生成时快照按 space_item_id 对账为迁移后的现路径。
func rewriteArtifactMetaPaths(ctx context.Context, db *gorm.DB) error {
	type metaRow struct {
		ID           uuid.UUID
		ArtifactMeta string
	}
	var rows []metaRow
	// artifact_meta 是 jsonb，PG 没有 jsonb 的 LIKE 操作符——CAST 成 TEXT 再筛。
	if err := db.WithContext(ctx).Model(&models.ArtifactRun{}).
		Select("id", "artifact_meta").
		Where("CAST(artifact_meta AS TEXT) LIKE ?", "%artifacts/%").
		Find(&rows).Error; err != nil {
		return err
	}
	updated := 0
	for _, row := range rows {
		var meta map[string]any
		if err := json.Unmarshal([]byte(row.ArtifactMeta), &meta); err != nil {
			continue
		}
		files, ok := meta["files"].(map[string]any)
		if !ok {
			continue
		}
		changed := false
		for _, v := range files {
			entry, ok := v.(map[string]any)
			if !ok {
				continue
			}
			itemID, _ := entry["space_item_id"].(string)
			oldPath, _ := entry["path"].(string)
			if itemID == "" || oldPath == "" {
				continue
			}
			var current string
			if err := db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
				Select("path").
				Where("id = ? AND deleted_at IS NULL", itemID).
				Scan(&current).Error; err != nil || current == "" || current == oldPath {
				continue
			}
			entry["path"] = current
			changed = true
		}
		if !changed {
			continue
		}
		payload, err := json.Marshal(meta)
		if err != nil {
			continue
		}
		if err := db.WithContext(ctx).Model(&models.ArtifactRun{}).
			Where("id = ?", row.ID).
			Update("artifact_meta", string(payload)).Error; err != nil {
			return err
		}
		updated++
	}
	if updated > 0 {
		slog.Info("MigrateSpaceArtifactFlatten: artifact_meta paths rewritten", "runs", updated)
	}
	return nil
}
