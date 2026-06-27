package bootstrap

import (
	"errors"
	"fmt"
	"log/slog"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// seedDiagram describes one builtin template the boot loop inserts if absent.
// Identity is (name, source_kind='builtin'); re-runs are idempotent.
type seedDiagram struct {
	Name        string
	Engine      string
	Description string
	Source      string
	Tags        []string // user-namespace builtin tags (not auto), so re-indexing won't clobber them
}

// builtinDiagrams is the P1 minimal seed — one template per registered engine,
// enough to validate the schema end-to-end and exercise the engine filter on
// the eventual /api/v1/diagrams listing. Full 23-template migration from
// web/app/src/app/(dashboard)/draw/_v2/lib/templates.ts is deferred to P1-β
// where the service layer + reindex API exist to verify the data round-trip.
var builtinDiagrams = []seedDiagram{
	{
		Name:        "基础流程图",
		Engine:      "mermaid",
		Description: "判断 / 步骤 / 分支的标准流程",
		Source: "flowchart TD\n" +
			"    Start([开始]) --> Decision{条件?}\n" +
			"    Decision -->|是| ActionA[执行 A]\n" +
			"    Decision -->|否| ActionB[执行 B]\n" +
			"    ActionA --> End([结束])\n" +
			"    ActionB --> End\n",
		Tags: []string{"flowchart", "basic"},
	},
	{
		Name:        "基础时序图",
		Engine:      "plantuml",
		Description: "两方交互的最小时序示例",
		Source: "@startuml\n" +
			"actor 用户\n" +
			"participant 前端\n" +
			"participant 后端\n" +
			"用户 -> 前端: 提交表单\n" +
			"前端 -> 后端: POST /submit\n" +
			"后端 --> 前端: 200 OK\n" +
			"前端 --> 用户: 显示成功\n" +
			"@enduml\n",
		Tags: []string{"sequence", "basic"},
	},
	{
		Name:        "基础有向图",
		Engine:      "graphviz",
		Description: "Graphviz DAG 起手式",
		Source: "digraph G {\n" +
			"  rankdir=LR;\n" +
			"  node [shape=box, style=rounded];\n" +
			"  Input -> Validate -> Process -> Output;\n" +
			"  Validate -> Error [label=\"fail\"];\n" +
			"}\n",
		Tags: []string{"graph", "basic"},
	},
	{
		Name:        "基础流程（D2）",
		Engine:      "d2",
		Description: "D2 三步管线",
		Source: "input -> validate -> process -> output\n" +
			"validate -> error: fail\n",
		Tags: []string{"flow", "basic"},
	},
	// 注：excalidraw / drawio 的「空白画布」起手白板曾在此 seed，因无实际
	// 价值（空白图无缩略图、占位噪音）于 task 202605211007 移除。
}

// EnsureSystemDiagrams seeds the builtin DiagramSet rows on first boot.
// Identity check is (name, source_kind='builtin'); subsequent boots no-op
// unless a builtin entry was deleted, in which case it's recreated.
//
// User-curated tags get the user namespace so a later auto-indexing pass
// is free to add more tags without overwriting these.
func EnsureSystemDiagrams(db *gorm.DB) error {
	if db == nil {
		return errors.New("db is nil")
	}

	// ADR 0019 S1：builtin = 平台账户持有（owner_id NOT NULL）。
	platformID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		return fmt.Errorf("seed system diagrams: %w", err)
	}

	created := 0
	for _, d := range builtinDiagrams {
		var existing models.DiagramSet
		err := db.Where("name = ? AND source_kind = ?", d.Name, models.DiagramSourceBuiltin).
			First(&existing).Error
		if err == nil {
			continue
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("lookup builtin diagram %q: %w", d.Name, err)
		}

		row := models.DiagramSet{
			Name:        d.Name,
			Engine:      d.Engine,
			Source:      d.Source,
			Description: d.Description,
			SourceKind:  models.DiagramSourceBuiltin,
			Visibility:  models.VisibilityPublic,
			Author:      "system",
			OwnerID:     platformID,
		}
		if err := db.Create(&row).Error; err != nil {
			return fmt.Errorf("insert builtin diagram %q: %w", d.Name, err)
		}

		for _, tag := range d.Tags {
			t := models.DiagramTag{
				DiagramID: row.ID,
				Namespace: models.DiagramTagUser,
				Tag:       tag,
				Weight:    1.0,
				Locked:    true, // builtin tags are pinned; auto-indexer must not delete
			}
			if err := db.Create(&t).Error; err != nil {
				return fmt.Errorf("insert builtin diagram tag %q/%q: %w", d.Name, tag, err)
			}
		}

		// Enqueue an index job so the background runner produces auto tags +
		// (when an embedder is configured) content / style vectors for this
		// seeded row. Without this the builtin set never gets indexed unless
		// someone manually hits POST /diagrams/:id/reindex — bug surfaced by
		// the drawv3-smoke run, see commands.md note in P7.
		job := models.DiagramIndexJob{
			DiagramID: row.ID,
			Status:    models.DiagramIndexJobPending,
		}
		if err := db.Create(&job).Error; err != nil {
			return fmt.Errorf("enqueue index job for builtin diagram %q: %w", d.Name, err)
		}

		created++
	}

	if created > 0 {
		slog.Info("Seeded builtin diagram sets", "count", created, "total", len(builtinDiagrams))
	}
	if err := EnsureBuiltinDiagramSetsPublic(db); err != nil {
		return err
	}
	return nil
}

// EnsureBuiltinDiagramSetsPublic repairs builtin visibility after seed.
// ADR 0019: source_kind is provenance only; builtin assets must be public to
// appear in the read-only library.
func EnsureBuiltinDiagramSetsPublic(db *gorm.DB) error {
	if db == nil {
		return errors.New("db is nil")
	}
	result := db.Model(&models.DiagramSet{}).
		Where("source_kind = ? AND visibility <> ?", models.DiagramSourceBuiltin, models.VisibilityPublic).
		Update("visibility", models.VisibilityPublic)
	if result.Error != nil {
		return fmt.Errorf("repair builtin diagram visibility: %w", result.Error)
	}
	if result.RowsAffected > 0 {
		slog.Info("Repaired builtin diagram visibility", "count", result.RowsAffected)
	}
	return nil
}
