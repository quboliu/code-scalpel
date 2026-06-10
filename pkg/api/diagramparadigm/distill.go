package diagramparadigm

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
)

const (
	diagramParadigmDistillMaxSourceChars = 32000
	diagramParadigmDistillNotice         = "蒸馏完成，产出候选版本。未改任何源图绑定，需后续显式绑定（S2b/S3）。"
)

// diagramParadigmMarkdownSchema 定义图范式的五分节 Markdown 骨架。
const diagramParadigmMarkdownSchema = `# <范式名>

## 画到什么程度（本引擎能力下）
<在当前引擎表达力边界内，该范式关注哪些抽象层级、范围与取舍——不是引擎无关的通用原则>

## 配色风格（本引擎）
<该引擎下的配色约定：节点/边/背景配色方案；style fill / color 等具体写法示例>

## 结构与布局风格（本引擎）
<分组/子图/方向（LR/TD）约定；连线类型/拐弯偏好；排布逻辑>

## 绑定引擎 + 能力边界与防漂移声明
<声明本范式绑定的引擎；列出依赖/不得逾越的引擎能力；越界即失效>

## Agent 元信息
<供画图 agent 参考：适用场景、优先级、硬性约束、风格画像>`

// diagramParadigmDistillerPrompt 图范式蒸馏 system prompt。
const diagramParadigmDistillerPrompt = `你是「图范式蒸馏师」。你的任务：阅读用户提供的若干张图的源码（mermaid / graphviz / d2 / drawio 等 DSL），把它们在某个特定图引擎下共有的「画图方法论」蒸馏成一份高度凝练、可复用、可被画图 agent 参考的「图范式 Markdown」。

牢记：范式不是图源码的复述，也不是具体内容的摘要，更不是套话模板。它是更高一层的东西——这一类图「在这个引擎下该怎么画、用什么抽象层级、什么配色/布局风格、依赖哪些引擎能力、不能逾越哪些边界」的方法论。

要求：
1. 只蒸馏方法论，不复制源图的具体内容、业务细节、节点名称。
2. 抓多张图之间「共有的、可迁移的」套路；个别图的偶然特征不要写进去。
3. 所有内容必须锚定在该引擎的能力框架内；脱离引擎谈画法会漂移失效。
4. 能力边界部分要列出该引擎支持/不支持的关键特性，防止后续 agent 逾越（防漂移）。
5. 若给了 goal 或 tuning，据此调整范式的侧重，但不得编造源图不支持的方法论。
6. 语言用中文。文字要凝练、可操作，避免空泛。

输出：严格输出完整 Markdown，不要任何额外解释，不要 JSON，不要 markdown 代码围栏。必须保留以下一级/二级标题结构，缺省章节允许为空但标题必须保留：
` + diagramParadigmMarkdownSchema

// DistillResult 蒸馏结果。
type DistillResult struct {
	Template          models.DiagramTemplate
	Version           models.DiagramTemplateVersion
	CandidateMarkdown string
	CreatedTemplate   bool
	Notice            string
}

// DistillParadigm 执行图范式蒸馏：
//  1. 校验 source diagrams 与目标 engine 必须一致（硬约束）。
//  2. 读取 DiagramSet.Source（v1 source-only）。
//  3. 调 LLM 产候选范式 Markdown（五分节）。
//  4. 落库候选版本到图范式（不改源图绑定）。
func (s *Service) DistillParadigm(ctx context.Context, userID uuid.UUID, req DistillParadigmRequest) (*DistillResult, error) {
	if strings.TrimSpace(req.Engine) == "" {
		return nil, fmt.Errorf("%w: engine is required for diagram paradigm distill", ErrInvalidRequest)
	}
	if len(req.SourceDiagramIDs) == 0 {
		return nil, fmt.Errorf("%w: source_diagram_ids cannot be empty", ErrInvalidRequest)
	}

	// 解析并校验源图，强制同引擎
	sourceIDs, diagrams, err := s.loadAndValidateSourceDiagrams(req.Engine, req.SourceDiagramIDs)
	if err != nil {
		return nil, err
	}

	// 可选：校验 target_template_id 存在且可变更
	var targetTemplateID *uuid.UUID
	if req.TargetTemplateID != nil && strings.TrimSpace(*req.TargetTemplateID) != "" {
		tid, err := uuid.Parse(*req.TargetTemplateID)
		if err != nil {
			return nil, fmt.Errorf("%w: invalid target_template_id", ErrInvalidRequest)
		}
		if _, err := s.findMutableTemplate(s.db, userID, tid); err != nil {
			return nil, err
		}
		targetTemplateID = &tid
	}

	// 调 LLM 产候选 Markdown
	candidateMarkdown, err := s.distillCandidateMarkdown(ctx, req, diagrams)
	if err != nil {
		return nil, err
	}

	// 构造 sample_context
	sourceIDStrs := make([]string, len(sourceIDs))
	for i, id := range sourceIDs {
		sourceIDStrs[i] = id.String()
	}
	sampleCtx := mustMarshalMap(map[string]any{
		"source":              "distill",
		"engine":              req.Engine,
		"source_diagram_ids":  sourceIDStrs,
		"goal":                strings.TrimSpace(req.Goal),
		"distilled_at_marker": time.Now().UTC().Format(time.RFC3339),
	})

	// 落库
	var tmpl models.DiagramTemplate
	var ver models.DiagramTemplateVersion
	createdTemplate := targetTemplateID == nil

	err = s.db.Transaction(func(tx *gorm.DB) error {
		if targetTemplateID != nil {
			found, err := s.findMutableTemplate(tx, userID, *targetTemplateID)
			if err != nil {
				return err
			}
			tmpl = *found
			var maxVer int
			if err := tx.Model(&models.DiagramTemplateVersion{}).
				Where("template_id = ?", tmpl.ID).
				Select("COALESCE(MAX(version_no), 0)").
				Scan(&maxVer).Error; err != nil {
				return err
			}
			ver = models.DiagramTemplateVersion{
				ID:            uuid.New(),
				TemplateID:    tmpl.ID,
				VersionNo:     maxVer + 1,
				BodyMarkdown:  candidateMarkdown,
				SchemaVersion: 0,
				ParadigmJSON:  "{}",
				SampleContext: sampleCtx,
				Status:        models.DiagramTemplateStatusActive,
				CreatedBy:     &userID,
			}
			return tx.Create(&ver).Error
		}

		// 创建新 template + 版本 v1
		tmplID := uuid.New()
		verID := uuid.New()
		name := distillTemplateName(req)
		slug, err := s.uniqueSlug(tx, firstNonEmpty(name, "distilled-diagram-paradigm"))
		if err != nil {
			return err
		}
		tmpl = models.DiagramTemplate{
			ID:          tmplID,
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Goal),
			Engine:      req.Engine,
			OwnerID:     &userID,
			Visibility:  models.DiagramTemplateVisibilityPrivate,
			Status:      models.DiagramTemplateStatusActive,
		}
		if err := tx.Create(&tmpl).Error; err != nil {
			return err
		}
		ver = models.DiagramTemplateVersion{
			ID:            verID,
			TemplateID:    tmplID,
			VersionNo:     1,
			BodyMarkdown:  candidateMarkdown,
			SchemaVersion: 0,
			ParadigmJSON:  "{}",
			SampleContext: sampleCtx,
			Status:        models.DiagramTemplateStatusActive,
			CreatedBy:     &userID,
		}
		if err := tx.Create(&ver).Error; err != nil {
			return err
		}
		if err := tx.Model(&tmpl).Update("default_version_id", verID).Error; err != nil {
			return err
		}
		tmpl.DefaultVersionID = &verID
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &DistillResult{
		Template:          tmpl,
		Version:           ver,
		CandidateMarkdown: candidateMarkdown,
		CreatedTemplate:   createdTemplate,
		Notice:            diagramParadigmDistillNotice,
	}, nil
}

// loadAndValidateSourceDiagrams 加载源图并强校验所有图的 engine == targetEngine。
// 同引擎是硬约束（ADR 0014 §一 防漂移）。
func (s *Service) loadAndValidateSourceDiagrams(targetEngine string, rawIDs []string) ([]uuid.UUID, []models.DiagramSet, error) {
	if len(rawIDs) == 0 {
		return nil, nil, fmt.Errorf("%w: source_diagram_ids cannot be empty", ErrInvalidRequest)
	}

	ids := make([]uuid.UUID, 0, len(rawIDs))
	seen := make(map[uuid.UUID]struct{})
	for _, raw := range rawIDs {
		id, err := uuid.Parse(strings.TrimSpace(raw))
		if err != nil {
			return nil, nil, fmt.Errorf("%w: invalid diagram id %q", ErrInvalidRequest, raw)
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	if len(ids) == 0 {
		return nil, nil, fmt.Errorf("%w: source_diagram_ids cannot be empty", ErrInvalidRequest)
	}

	diagrams := make([]models.DiagramSet, 0, len(ids))
	for _, id := range ids {
		var d models.DiagramSet
		if err := s.db.First(&d, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, nil, fmt.Errorf("%w: diagram %s", ErrDiagramSetNotFound, id)
			}
			return nil, nil, err
		}
		// 同引擎强校验（ADR 0014 §一 防漂移硬约束）
		if d.Engine != targetEngine {
			return nil, nil, fmt.Errorf("%w: diagram %s has engine %q but target engine is %q",
				ErrEngineMismatch, id, d.Engine, targetEngine)
		}
		diagrams = append(diagrams, d)
	}
	return ids, diagrams, nil
}

// distillCandidateMarkdown 调用 LLM 产出候选图范式 Markdown。
// 若无 LLM，返回 stub（TODO stub 留作 CI 环境）。
func (s *Service) distillCandidateMarkdown(ctx context.Context, req DistillParadigmRequest, diagrams []models.DiagramSet) (string, error) {
	systemPrompt := s.resolveDistillerPrompt(req.Engine)
	userPrompt := buildDistillUserPrompt(req, diagrams)

	if s.llm == nil || !s.llm.Available() {
		// stub：无 LLM 时产出最小合规 Markdown，供 CI build 测试
		return buildStubParadigmMarkdown(req.Engine, len(diagrams)), nil
	}

	model := s.llmModel
	if model == "" {
		model = "deepseek-chat"
	}
	result, err := s.llm.Complete(ctx, generationruntime.CompletionRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
	})
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrDistillLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return "", fmt.Errorf("%w: empty response", ErrDistillLLMFailed)
	}

	markdown := stripMarkdownFence(result.Content)
	if strings.TrimSpace(markdown) == "" {
		return "", fmt.Errorf("%w: empty markdown output", ErrDistillInvalidOutput)
	}
	return markdown, nil
}

// resolveDistillerPrompt 优先读 DB 中 diagram_paradigm_distiller skill（target_type=draw），
// 未找到时回落内置 prompt。引用该引擎的引擎 skill 作为边界依据（ADR 0014 §一.7）。
func (s *Service) resolveDistillerPrompt(engine string) string {
	// 尝试读取该引擎的 engine skill 能力 profile 作为边界框定依据
	var engineSkill models.Skill
	engineSkillPrompt := ""
	if err := s.db.Where("target_type = ? AND config->>'engine' = ? AND status = ?",
		"draw", engine, "active").
		Order("visibility ASC").First(&engineSkill).Error; err == nil {
		if p := strings.TrimSpace(engineSkill.Prompt); p != "" {
			engineSkillPrompt = p
		}
	}

	// 尝试读取 diagram_paradigm_distiller freeform skill
	var distillerSkill models.Skill
	if err := s.db.Where("slug = ? AND status = ?", "diagram_paradigm_distiller", "active").
		First(&distillerSkill).Error; err == nil {
		if p := strings.TrimSpace(distillerSkill.Prompt); p != "" {
			base := p
			if engineSkillPrompt != "" {
				base = base + "\n\n【该引擎的能力 profile（供边界框定参考）】\n" + engineSkillPrompt
			}
			return base + "\n\n【强制输出契约】只输出完整 Markdown，不要 JSON，不要代码围栏，不要解释。必须保留如下标题：\n" + diagramParadigmMarkdownSchema
		}
	}

	// 内置 prompt，可选注入 engine skill profile
	if engineSkillPrompt != "" {
		return diagramParadigmDistillerPrompt + "\n\n【该引擎的能力 profile（供边界框定参考）】\n" + engineSkillPrompt
	}
	return diagramParadigmDistillerPrompt
}

// buildDistillUserPrompt 拼 user prompt（图源码优先）。
func buildDistillUserPrompt(req DistillParadigmRequest, diagrams []models.DiagramSet) string {
	var b strings.Builder
	b.WriteString("请从以下源图中蒸馏共同画图范式。\n\n")
	b.WriteString("目标引擎：")
	b.WriteString(req.Engine)
	b.WriteString("\n")
	b.WriteString("目标(goal)：")
	b.WriteString(emptyAsUnset(req.Goal))
	b.WriteString("\n\n")

	perBudget := diagramParadigmDistillMaxSourceChars
	if len(diagrams) > 0 {
		perBudget = diagramParadigmDistillMaxSourceChars / len(diagrams)
		if perBudget < 400 {
			perBudget = 400
		}
	}

	for i := range diagrams {
		d := &diagrams[i]
		fmt.Fprintf(&b, "## 源图 %d\n", i+1)
		b.WriteString("diagram_id: ")
		b.WriteString(d.ID.String())
		b.WriteString("\n名称: ")
		b.WriteString(emptyAsUnset(d.Name))
		b.WriteString("\n引擎: ")
		b.WriteString(d.Engine)
		b.WriteString("\n\n图源码：\n")
		b.WriteString(truncateWithMarker(d.Source, perBudget))
		b.WriteString("\n\n")
	}
	b.WriteString("请只输出符合 system prompt 固定五分节结构的完整 Markdown。")
	return b.String()
}

// buildStubParadigmMarkdown 在无 LLM 时产出最小合规 stub（仅供 CI 测试）。
func buildStubParadigmMarkdown(engine string, sourceCount int) string {
	return fmt.Sprintf(`# %s 图范式（stub）

## 画到什么程度（本引擎能力下）
stub：基于 %d 张源图蒸馏（无 LLM，CI stub）。

## 配色风格（本引擎）
stub。

## 结构与布局风格（本引擎）
stub。

## 绑定引擎 + 能力边界与防漂移声明
绑定引擎：%s。

## Agent 元信息
stub。`, engine, sourceCount, engine)
}

// distillTemplateName 根据 req 生成范式名称。
func distillTemplateName(req DistillParadigmRequest) string {
	if name := strings.TrimSpace(req.Name); name != "" {
		return name
	}
	goal := strings.TrimSpace(req.Goal)
	if goal != "" {
		return "图范式：" + truncateString(strings.ReplaceAll(goal, "\n", " "), 80)
	}
	return req.Engine + " 图范式（蒸馏）"
}

// mustMarshalMap JSON 序列化，失败时返回 "{}"。
func mustMarshalMap(m map[string]any) string {
	b, err := json.Marshal(m)
	if err != nil {
		return "{}"
	}
	return string(b)
}

// stripMarkdownFence 去掉 LLM 输出的 ```markdown ``` 围栏。
func stripMarkdownFence(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	lines := strings.Split(trimmed, "\n")
	if len(lines) < 2 {
		return trimmed
	}
	first := strings.TrimSpace(lines[0])
	last := strings.TrimSpace(lines[len(lines)-1])
	if isFenceStart(first, "```") && isFenceClose(last, "```") {
		return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	if isFenceStart(first, "~~~") && isFenceClose(last, "~~~") {
		return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	return trimmed
}

func isFenceStart(line, marker string) bool {
	if !strings.HasPrefix(line, marker) {
		return false
	}
	rest := strings.TrimSpace(strings.TrimPrefix(line, marker))
	return rest == "" || strings.EqualFold(rest, "markdown") || strings.EqualFold(rest, "md")
}

func isFenceClose(line, marker string) bool {
	return line == marker
}

func emptyAsUnset(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return "未提供"
	}
	return v
}

func truncateWithMarker(v string, max int) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return "（空）"
	}
	if max <= 0 {
		return ""
	}
	runes := []rune(v)
	if len(runes) <= max {
		return v
	}
	return string(runes[:max]) + "\n[…已截断…]"
}
