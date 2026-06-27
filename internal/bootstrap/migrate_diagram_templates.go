package bootstrap

import (
	"embed"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 4 个引擎 //go:embed —— 与 seed_templates.go 中的 embed 同路径，Go 编译器复用
// 同一份 binary 数据，不会真的多占空间。

//go:embed templates/mermaid/*.mmd
var diagMermaidFS embed.FS

//go:embed templates/graphviz/*.dot
var diagGraphvizFS embed.FS

//go:embed templates/d2/*.d2
var diagD2FS embed.FS

//go:embed templates/plantuml/*.puml
var diagPlantumlFS embed.FS

type diagSpec struct {
	FS     embed.FS
	Dir    string
	Ext    string
	Engine string
}

var diagSpecs = []diagSpec{
	{FS: diagMermaidFS, Dir: "templates/mermaid", Ext: ".mmd", Engine: "mermaid"},
	{FS: diagGraphvizFS, Dir: "templates/graphviz", Ext: ".dot", Engine: "graphviz"},
	{FS: diagD2FS, Dir: "templates/d2", Ext: ".d2", Engine: "d2"},
	{FS: diagPlantumlFS, Dir: "templates/plantuml", Ext: ".puml", Engine: "plantuml"},
}

// EnsureBuiltinDiagramSetsFromTemplates walks internal/bootstrap/templates/
// {mermaid,d2,graphviz,plantuml} and inserts one DiagramSet (source_kind=builtin)
// per source file. Each row gets two locked user-namespace tags: the engine name
// and "sample", so the auto-indexer (if later enabled) won't strip them.
//
// 与 EnsureSystemDiagrams（6 个手写最小集）共存 — 后者覆盖每引擎 1 个最基础例子
// 用于 schema 端到端 validation；本函数提供仓库 templates/ 下完整 137 个图源。
//
// 幂等：以 (name, source_kind=builtin) 去重，重复 boot no-op。
//
// 不入 diagram_index_jobs 队列 —— drawv3-smoke 当前未配 embedding provider，
// 跳过 enqueue 避免 jobs 堆积；后续若要全文检索这批 builtin，独立任务起。
func EnsureBuiltinDiagramSetsFromTemplates(db *gorm.DB) error {
	if db == nil {
		return errors.New("db is nil")
	}

	// ADR 0019 S1：builtin = 平台账户持有（owner_id NOT NULL）。
	platformID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		return fmt.Errorf("seed builtin diagram sets: %w", err)
	}

	totalCreated := 0
	for _, spec := range diagSpecs {
		entries, err := spec.FS.ReadDir(spec.Dir)
		if err != nil {
			slog.Warn("读取 embed diagram 目录失败", "dir", spec.Dir, "error", err)
			continue
		}
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(e.Name(), spec.Ext) {
				continue
			}
			body, err := spec.FS.ReadFile(spec.Dir + "/" + e.Name())
			if err != nil {
				continue
			}
			baseName := strings.TrimSuffix(e.Name(), spec.Ext)
			// name 含 engine：避免跨引擎同 basename 冲突（如 ceshi.mmd + ceshi.dot 都存在）
			name := fmt.Sprintf("%s (%s)", baseName, spec.Engine)

			// 去重：(name, source_kind=builtin)
			var existing models.DiagramSet
			err = db.Where("name = ? AND source_kind = ?", name, models.DiagramSourceBuiltin).
				First(&existing).Error
			if err == nil {
				continue
			}
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				slog.Warn("查询 builtin diagram 失败", "name", name, "error", err)
				continue
			}

			row := models.DiagramSet{
				Name:        name,
				Engine:      spec.Engine,
				Source:      string(body),
				Description: fmt.Sprintf("内置样例（来自 %s）", spec.Dir),
				SourceKind:  models.DiagramSourceBuiltin,
				Visibility:  models.VisibilityPublic,
				Author:      "system",
				OwnerID:     platformID,
			}
			if err := db.Create(&row).Error; err != nil {
				slog.Warn("插入 builtin diagram 失败", "name", name, "error", err)
				continue
			}

			// 与 EnsureSystemDiagrams 同模式：user-namespace 锁定 tags，
			// 这样未来 indexer 跑起来时也不会把这些 tag 删掉。
			for _, tagName := range []string{spec.Engine, "sample"} {
				t := models.DiagramTag{
					DiagramID: row.ID,
					Namespace: models.DiagramTagUser,
					Tag:       tagName,
					Weight:    1.0,
					Locked:    true,
				}
				if err := db.Create(&t).Error; err != nil {
					slog.Warn("插入 builtin diagram tag 失败", "name", name, "tag", tagName, "error", err)
				}
			}
			totalCreated++
		}
	}

	if totalCreated > 0 {
		slog.Info("Seeded builtin diagram sets from templates/", "count", totalCreated)
	}
	if err := EnsureBuiltinDiagramSetsPublic(db); err != nil {
		return err
	}
	return nil
}
