package bootstrap

import (
	"errors"
	"fmt"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// MigrateWritingParadigms（task 202607160953 收编阶段 A·汲取迁移）：
// 旧写作范式系统（DocumentTemplate）仅有的两份平台 seed 章法，转换为统一范式
// （paradigms，target_kind=document，平台账户持有，public）。这是「汲取-融合-
// 彻底丢弃」裁决里「汲取」的落点——内容迁移后归数据管理（不再由 seeder 强刷，
// 尊重统一系统 user_edited 语义），旧系统随后整体删除。
//
// 幂等：按 source_meta->>'legacy_slug' 判存，存在即跳过（不覆盖后续人工编辑）。
// 顺带清掉旧系统专属的 doc_paradigm_distiller skill 行（其 seed 已随本任务删除，
// 不清则成 /skills 页死资产）。
func MigrateWritingParadigms(db *gorm.DB) error {
	type writingParadigmSpec struct {
		LegacySlug   string
		Title        string
		Summary      string
		BodyMarkdown string
	}

	specs := []writingParadigmSpec{
		{
			LegacySlug: "doc-creation-technical-design",
			Title:      "技术设计文档",
			Summary:    "用于从代码项目、参考文档和图表模板生成可审查的技术设计文档。",
			BodyMarkdown: `# 技术设计文档

## 背景与目标

说明业务背景、用户目标和成功标准。

## 现状与证据

列出来自代码集、参考文档或联网搜索的关键事实，并标明来源。

## 方案设计

描述候选方案、取舍理由、最终方案和关键交互路径。

## 数据与接口影响

说明新增或修改的数据结构、API、权限边界与兼容性。

## 风险与回滚

列出高影响风险、规避措施、灰度策略和回滚步骤。

## 验证计划

列出构建、测试、冒烟和症状级验证方法。
`,
		},
		{
			LegacySlug: "doc-creation-project-brief",
			Title:      "项目导读文档",
			Summary:    "用于沉淀跨项目导读、模块地图、核心链路和后续阅读路线。",
			BodyMarkdown: `# 项目导读文档

## 一句话定位

用一句话说明项目解决什么问题。

## 模块地图

按职责说明核心模块、边界和依赖关系。

## 核心链路

描述主要运行路径、入口函数、关键数据流。

## 重要证据

列出支撑判断的代码位置、文档来源和图表引用。

## 阅读路线

给新读者一个由浅入深的阅读顺序。

## 后续问题

列出仍需人工确认或继续探索的问题。
`,
		},
	}

	platformID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		return fmt.Errorf("migrate writing paradigms: resolve platform owner: %w", err)
	}

	return db.Transaction(func(tx *gorm.DB) error {
		for _, spec := range specs {
			var existing models.Paradigm
			err := tx.Where("source_meta->>'legacy_slug' = ?", spec.LegacySlug).First(&existing).Error
			if err == nil {
				continue // 已迁移（可能已被用户编辑），跳过
			}
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}

			paradigm := models.Paradigm{
				OwnerID:       platformID,
				Visibility:    models.ParadigmVisibilityPublic,
				TargetKind:    models.ParadigmTargetKindDocument,
				Origin:        models.ParadigmOriginSystem,
				Title:         spec.Title,
				Summary:       spec.Summary,
				BodyMarkdown:  spec.BodyMarkdown,
				Applicability: spec.Summary,
				SourceMeta: fmt.Sprintf(
					`{"source":"writing-paradigm-consolidation","task":"202607160953","legacy_slug":%q}`,
					spec.LegacySlug,
				),
			}
			if err := paradigm.Validate(); err != nil {
				return fmt.Errorf("migrate writing paradigms: validate %s: %w", spec.LegacySlug, err)
			}
			if err := tx.Create(&paradigm).Error; err != nil {
				return fmt.Errorf("migrate writing paradigms: create %s: %w", spec.LegacySlug, err)
			}
		}

		// 旧系统专属蒸馏 skill 退役（seed 项已删，清库行防死资产）。
		if err := tx.Exec(`DELETE FROM skills WHERE slug = 'doc_paradigm_distiller'`).Error; err != nil {
			return fmt.Errorf("migrate writing paradigms: retire distiller skill: %w", err)
		}
		return nil
	})
}
