package bootstrap

import (
	"errors"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type systemDocumentTemplateSpec struct {
	Slug            string
	Name            string
	Description     string
	Category        string
	Tags            string
	BodyMarkdown    string
	VariablesSchema string
	DiagramSlots    string
	SampleContext   string
}

// EnsureSystemDocumentTemplates seeds the Workbench Doc system template pool.
// It is idempotent and only refreshes system-owned template rows.
func EnsureSystemDocumentTemplates(db *gorm.DB) error {
	specs := []systemDocumentTemplateSpec{
		{
			Slug:        "doc-creation-technical-design",
			Name:        "技术设计文档",
			Description: "用于从代码项目、参考文档和图表模板生成可审查的技术设计文档。",
			Category:    "technical",
			Tags:        `["技术设计","架构","验证"]`,
			BodyMarkdown: `# {{title}}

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
			VariablesSchema: `{"type":"object","properties":{"title":{"type":"string"}}}`,
			DiagramSlots:    `[{"name":"architecture","description":"方案结构图，可选"}]`,
			SampleContext:   `{"title":"Doc Creation 技术设计"}`,
		},
		{
			Slug:        "doc-creation-project-brief",
			Name:        "项目导读文档",
			Description: "用于沉淀跨项目导读、模块地图、核心链路和后续阅读路线。",
			Category:    "onboarding",
			Tags:        `["项目导读","模块地图","阅读路线"]`,
			BodyMarkdown: `# {{title}}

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
			VariablesSchema: `{"type":"object","properties":{"title":{"type":"string"}}}`,
			DiagramSlots:    `[{"name":"module-map","description":"模块关系图，可选"}]`,
			SampleContext:   `{"title":"项目导读"}`,
		},
	}

	// ADR 0019 S1：builtin = 平台账户持有（owner_id NOT NULL）。
	platformID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		return fmt.Errorf("seed system document templates: %w", err)
	}

	return db.Transaction(func(tx *gorm.DB) error {
		for i := range specs {
			spec := specs[i]
			if err := ensureSystemDocumentTemplate(tx, spec, platformID); err != nil {
				return err
			}
		}
		return nil
	})
}

func ensureSystemDocumentTemplate(db *gorm.DB, spec systemDocumentTemplateSpec, platformID uuid.UUID) error {
	var tmpl models.DocumentTemplate
	err := db.Where("slug = ?", spec.Slug).First(&tmpl).Error
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		tmpl = models.DocumentTemplate{
			Slug:        spec.Slug,
			Name:        spec.Name,
			Description: spec.Description,
			Category:    spec.Category,
			Tags:        spec.Tags,
			Visibility:  models.DocumentTemplateVisibilityPublic,
			Status:      models.DocumentTemplateStatusActive,
			OwnerID:     platformID,
		}
		if err := db.Create(&tmpl).Error; err != nil {
			return err
		}
	} else {
		if tmpl.Visibility != models.DocumentTemplateVisibilityPublic {
			return nil
		}
		if err := db.Model(&tmpl).Updates(map[string]any{
			"name":        spec.Name,
			"description": spec.Description,
			"category":    spec.Category,
			"tags":        spec.Tags,
			"status":      models.DocumentTemplateStatusActive,
		}).Error; err != nil {
			return err
		}
	}

	var version models.DocumentTemplateVersion
	err = db.Where("template_id = ? AND version_no = ?", tmpl.ID, 1).First(&version).Error
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		version = models.DocumentTemplateVersion{
			TemplateID:      tmpl.ID,
			VersionNo:       1,
			BodyMarkdown:    spec.BodyMarkdown,
			VariablesSchema: spec.VariablesSchema,
			DiagramSlots:    spec.DiagramSlots,
			SampleContext:   spec.SampleContext,
			Status:          models.DocumentTemplateStatusActive,
		}
		if err := db.Create(&version).Error; err != nil {
			return err
		}
	} else {
		if err := db.Model(&version).Updates(map[string]any{
			"body_markdown":    spec.BodyMarkdown,
			"variables_schema": spec.VariablesSchema,
			"diagram_slots":    spec.DiagramSlots,
			"sample_context":   spec.SampleContext,
			"status":           models.DocumentTemplateStatusActive,
		}).Error; err != nil {
			return err
		}
	}

	return db.Model(&tmpl).Update("default_version_id", version.ID).Error
}
