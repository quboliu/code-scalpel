package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

const (
	docParadigmDistillMaxSourceChars = 32000
	docParadigmDistillNotice         = "未改任何源文章绑定，需后续显式绑定。"
)

const docParadigmDistillerPrompt = `你是「写作范式蒸馏师」。你的任务：阅读用户提供的若干篇文章的元信息（结构提取 / 格式规则 / 推理流，可能还有正文摘要），把它们共有的「写作方法论」蒸馏成一份高度凝练、可复用、可被其他写作 agent 参考的「写作范式」。

牢记：范式不是大纲，不是这些文章的内容摘要，不是套话模板。它是更高一层的东西——这一类文章「该怎么谋篇、从什么角度思考、用什么思维方式展开论证、以什么风格表达」的方法论。就像总结一位资深作家的写作 skill，而不是复述他写过什么。

要求：
1. 只蒸馏方法论与范式，不复制源文章的具体内容、事实、数据。
2. 抓多篇之间「共有的、可迁移的」套路；个别文章的偶然特征不要写进去。
3. 若用户给了目标(goal)或微调(tuning)，据此调整范式的侧重，但不得编造源文章不支持的方法论。
4. outline 仅在多篇源文章确实共享一套清晰章节骨架时才给出（enabled=true）；否则 enabled=false、sections 留空——范式可以不含大纲。
5. agent_meta 要让其他 agent 能可靠据此写作：applicability 说清适用/不适用场景，priority 给出四轴侧重顺序，constraints 给硬性 must/should/avoid，style_profile 给语气/格式/证据偏好。
6. 语言用中文（除非源文章明显是英文写作范式）。文字要凝练、可操作，避免空泛。

输出：严格输出一个 JSON 对象，不要任何额外文字、解释或 markdown 代码围栏。JSON 必须符合以下形状（缺省的数组给 []，字符串给 ""）：
{
  "guidance": "一段总纲：这类文章的灵魂、写给谁、要达成什么",
  "structure_paradigm": {"summary":"谋篇布局方法论概述","progression":["展开脉络步骤..."],"section_roles":[{"title":"章节角色名","purpose":"该角色承担什么","must_include":[],"avoid":[]}]},
  "format_rules": {"summary":"表达/风格范式概述","tone":["语气特征"],"heading_style":"","paragraph_style":"","lists_tables":"","must":[],"avoid":[]},
  "reasoning_pattern": {"summary":"思维方式/论证范式概述","claim_flow":["论证主线步骤"],"evidence_policy":["证据使用原则"],"tradeoff_style":"","counterargument_handling":""},
  "outline": {"enabled": false, "sections": [{"level":2,"title":"","purpose":"","required":true}]},
  "agent_meta": {
    "meta_version":1,
    "summary":"一句话概括这套范式",
    "applicability":{"use_when":[],"avoid_when":[]},
    "priority":["reasoning_pattern","structure_paradigm","format_rules","outline"],
    "constraints":{"must":[],"should":[],"avoid":[]},
    "style_profile":{"tone":[],"format":[],"evidence":[]}
  }
}`

type DistillParadigmResult struct {
	Template        models.DocumentTemplate
	Version         models.DocumentTemplateVersion
	Paradigm        paradigm.ParadigmDoc
	CreatedTemplate bool
	Notice          string
}

func (s *Service) DistillParadigm(ctx context.Context, userID uuid.UUID, req DistillParadigmRequest) (*DistillParadigmResult, error) {
	sourceIDs, err := parseRequiredUUIDs(req.SourceDocumentIDs)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	docs := make([]*models.Document, 0, len(sourceIDs))
	for _, sourceID := range sourceIDs {
		doc, err := s.findReadableDocument(userID, sourceID)
		if err != nil {
			return nil, err
		}
		docs = append(docs, doc)
	}

	targetTemplateID, err := parseOptionalUUID(req.TargetTemplateID)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if targetTemplateID != nil {
		if _, err := s.findMutableTemplate(s.db, userID, *targetTemplateID); err != nil {
			return nil, err
		}
	}
	if s.llm == nil || !s.llm.Available() {
		return nil, ErrParadigmDistillLLMUnavailable
	}

	model := s.llmModel
	if model == "" {
		model = "deepseek-chat"
	}
	result, err := s.llm.Complete(ctx, generationruntime.CompletionRequest{
		Model:        model,
		SystemPrompt: s.resolveParadigmDistillerPrompt(),
		UserPrompt:   buildParadigmDistillUserPrompt(req, docs),
	})
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrParadigmDistillLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return nil, fmt.Errorf("%w: empty response", ErrParadigmDistillLLMFailed)
	}

	raw := strings.TrimSpace(result.Content)
	normalized, err := paradigm.Normalize(paradigm.SchemaVersionParadigmDoc, raw, "")
	if err != nil {
		return nil, invalidParadigmOutputError(err, raw)
	}
	if err := paradigm.Validate(normalized); err != nil {
		return nil, invalidParadigmOutputError(err, raw)
	}
	normalizedJSON, err := json.Marshal(normalized)
	if err != nil {
		return nil, err
	}

	resultModel := result.Model
	if resultModel == "" {
		resultModel = model
	}
	sourceIDStrings := uuidStrings(sourceIDs)
	sampleContext := mustMarshalMap(map[string]any{
		"source":              "distill",
		"source_document_ids": sourceIDStrings,
		"goal":                strings.TrimSpace(req.Goal),
		"model":               resultModel,
		"distilled_at_marker": time.Now().UTC().Format(time.RFC3339),
	})

	var template models.DocumentTemplate
	var version models.DocumentTemplateVersion
	createdTemplate := targetTemplateID == nil
	err = s.db.Transaction(func(tx *gorm.DB) error {
		if targetTemplateID != nil {
			found, err := s.findMutableTemplate(tx, userID, *targetTemplateID)
			if err != nil {
				return err
			}
			template = *found
			var maxVersion int
			if err := tx.Model(&models.DocumentTemplateVersion{}).
				Where("template_id = ?", template.ID).
				Select("COALESCE(MAX(version_no), 0)").
				Scan(&maxVersion).Error; err != nil {
				return err
			}
			version = distillTemplateVersion(template.ID, maxVersion+1, string(normalizedJSON), sampleContext, userID)
			return tx.Create(&version).Error
		}

		templateID := uuid.New()
		versionID := uuid.New()
		name := distillTemplateName(req, docs)
		slug, err := s.uniqueTemplateSlugWithDB(tx, firstNonEmpty(name, "distilled-writing-paradigm"))
		if err != nil {
			return err
		}
		template = models.DocumentTemplate{
			ID:          templateID,
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Goal),
			Category:    "workbench-doc",
			Tags:        normalizeTags([]string{"workbench-doc", "distilled-paradigm"}),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     &userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.Create(&template).Error; err != nil {
			return err
		}
		version = distillTemplateVersion(templateID, 1, string(normalizedJSON), sampleContext, userID)
		version.ID = versionID
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if err := tx.Model(&template).Update("default_version_id", version.ID).Error; err != nil {
			return err
		}
		template.DefaultVersionID = &version.ID
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &DistillParadigmResult{
		Template:        template,
		Version:         version,
		Paradigm:        normalized,
		CreatedTemplate: createdTemplate,
		Notice:          docParadigmDistillNotice,
	}, nil
}

// resolveParadigmDistillerPrompt 优先用 DB 里 doc_paradigm_distiller skill 的 Prompt
// （单一真源，可经 /skills 管理后台编辑），未 seed 或为空时回落到内置常量。
// 与 doccollection.RunExtraction 读 skill.Prompt 的范式保持一致。
func (s *Service) resolveParadigmDistillerPrompt() string {
	var skill models.Skill
	if err := s.db.Where("slug = ? AND target_type = ?",
		"doc_paradigm_distiller", models.SkillTargetDocument).First(&skill).Error; err == nil {
		if p := strings.TrimSpace(skill.Prompt); p != "" {
			return skill.Prompt
		}
	}
	return docParadigmDistillerPrompt
}

func distillTemplateVersion(templateID uuid.UUID, versionNo int, paradigmJSON, sampleContext string, userID uuid.UUID) models.DocumentTemplateVersion {
	return models.DocumentTemplateVersion{
		ID:              uuid.New(),
		TemplateID:      templateID,
		VersionNo:       versionNo,
		BodyMarkdown:    "",
		SchemaVersion:   paradigm.SchemaVersionParadigmDoc,
		ParadigmJSON:    paradigmJSON,
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   sampleContext,
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
}

func (s *Service) findMutableTemplate(db *gorm.DB, userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := db.Where("id = ? AND status = ?", templateID, models.DocumentTemplateStatusActive).
		Where("visibility = ? OR owner_id = ?", models.DocumentTemplateVisibilitySystem, userID).
		First(&template).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplateNotFound
		}
		return nil, err
	}
	if template.Visibility == models.DocumentTemplateVisibilitySystem {
		return nil, ErrForbidden
	}
	if template.OwnerID == nil || *template.OwnerID != userID {
		return nil, ErrForbidden
	}
	return &template, nil
}

func buildParadigmDistillUserPrompt(req DistillParadigmRequest, docs []*models.Document) string {
	var b strings.Builder
	b.WriteString("请从以下源文章中蒸馏共同写作范式。\n\n")
	b.WriteString("目标(goal)：")
	b.WriteString(emptyAsUnset(req.Goal))
	b.WriteString("\n")
	b.WriteString("微调(tuning)：")
	b.WriteString(emptyAsUnset(req.Tuning))
	b.WriteString("\n\n")
	attachmentBudget, bodyBudget := distillSourceBudgets(len(docs))
	for i, doc := range docs {
		b.WriteString(fmt.Sprintf("## 源文章 %d\n", i+1))
		b.WriteString("document_id: ")
		b.WriteString(doc.ID.String())
		b.WriteString("\n标题: ")
		b.WriteString(emptyAsUnset(doc.Title))
		b.WriteString("\n\n结构提取(structure):\n")
		b.WriteString(truncateWithMarker(attachmentValue(doc.Attachments, "structure"), attachmentBudget))
		b.WriteString("\n\n格式规则(format):\n")
		b.WriteString(truncateWithMarker(attachmentValue(doc.Attachments, "format"), attachmentBudget))
		b.WriteString("\n\n推理流(reasoning):\n")
		b.WriteString(truncateWithMarker(attachmentValue(doc.Attachments, "reasoning"), attachmentBudget))
		if bodyBudget > 0 {
			b.WriteString("\n\n正文摘要/摘录（截断，仅辅助判断写作方法论，禁止复制事实内容）:\n")
			b.WriteString(truncateWithMarker(strings.TrimSpace(doc.Markdown), bodyBudget))
		}
		b.WriteString("\n\n")
	}
	b.WriteString("请只输出符合 system prompt 指定形状的 JSON 对象。")
	return b.String()
}

func distillSourceBudgets(sourceCount int) (int, int) {
	if sourceCount <= 0 {
		return 0, 0
	}
	perDoc := docParadigmDistillMaxSourceChars / sourceCount
	if perDoc < 400 {
		perDoc = 400
	}
	attachmentBudget := perDoc / 5
	bodyBudget := perDoc - attachmentBudget*3
	return attachmentBudget, bodyBudget
}

func attachmentValue(raw, key string) string {
	if strings.TrimSpace(raw) == "" || strings.TrimSpace(raw) == "{}" {
		return "未抽取"
	}
	var dict map[string]any
	if err := json.Unmarshal([]byte(raw), &dict); err != nil {
		return "未抽取"
	}
	value, ok := dict[key]
	if !ok || value == nil {
		return "未抽取"
	}
	switch typed := value.(type) {
	case string:
		if strings.TrimSpace(typed) == "" {
			return "未抽取"
		}
		return typed
	default:
		encoded, err := json.Marshal(typed)
		if err != nil || len(encoded) == 0 {
			return "未抽取"
		}
		return string(encoded)
	}
}

func distillTemplateName(req DistillParadigmRequest, docs []*models.Document) string {
	name := strings.TrimSpace(req.Name)
	if name != "" {
		return name
	}
	goal := strings.TrimSpace(req.Goal)
	if goal != "" {
		return "写作范式：" + truncateString(strings.ReplaceAll(goal, "\n", " "), 80)
	}
	if len(docs) == 1 && strings.TrimSpace(docs[0].Title) != "" {
		return "写作范式：" + truncateString(docs[0].Title, 80)
	}
	return "蒸馏写作范式"
}

func parseRequiredUUIDs(raw []string) ([]uuid.UUID, error) {
	if len(raw) == 0 {
		return nil, ErrInvalidRequest
	}
	out := make([]uuid.UUID, 0, len(raw))
	seen := make(map[uuid.UUID]struct{}, len(raw))
	for _, value := range raw {
		id, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, err
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	if len(out) == 0 {
		return nil, ErrInvalidRequest
	}
	return out, nil
}

func uuidStrings(ids []uuid.UUID) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		out = append(out, id.String())
	}
	return out
}

func invalidParadigmOutputError(err error, raw string) error {
	return fmt.Errorf("%w: %v; output_snippet=%q", ErrParadigmDistillInvalidOutput, err, truncateWithMarker(raw, 500))
}

func truncateWithMarker(value string, max int) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "未抽取"
	}
	if max <= 0 {
		return ""
	}
	if len([]rune(value)) <= max {
		return value
	}
	return truncateString(value, max) + "\n\n[…内容超长，已截断…]"
}

func emptyAsUnset(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "未提供"
	}
	return value
}
