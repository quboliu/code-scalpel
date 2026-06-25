package doccreation

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const docParadigmDistillMaxSourceChars = 32000

const paradigmMarkdownSchema = `# <范式名>

## 总纲
<这套范式的核心指导思想，一段话>

## 谋篇布局
<整体结构范式：递进逻辑、每个部分的角色与目的>

## 格式规范
<语气、标题风格、段落/列表/表格规范、必须/避免>

## 论证范式
<主张如何展开、证据策略、权衡呈现、反驳处理>

## 提纲（可选）
<若该范式带具体章节提纲，列在这里>

## Agent 元信息（可选）
<供创作 agent 参考的适用场景/优先级/约束/风格画像>`

const docParadigmDistillerPrompt = `你是「写作范式蒸馏师」。你的任务：阅读用户提供的若干篇文章的元信息（结构提取 / 格式规则 / 推理流，可能还有正文摘要），把它们共有的「写作方法论」蒸馏成一份高度凝练、可复用、可被其他写作 agent 参考的「写作范式 Markdown」。

牢记：范式不是大纲，不是这些文章的内容摘要，不是套话模板。它是更高一层的东西——这一类文章「该怎么谋篇、从什么角度思考、用什么思维方式展开论证、以什么风格表达」的方法论。就像总结一位资深作家的写作 skill，而不是复述他写过什么。

要求：
1. 只蒸馏方法论与范式，不复制源文章的具体内容、事实、数据。
2. 抓多篇之间「共有的、可迁移的」套路；个别文章的偶然特征不要写进去。
3. 若用户给了目标(goal)或微调(tuning)，据此调整范式的侧重，但不得编造源文章不支持的方法论。
4. 「提纲」仅在多篇源文章确实共享一套清晰章节骨架时填写；否则保留标题并写“无固定提纲”或留空。
5. 「Agent 元信息」要让其他 agent 能可靠据此写作：适用/不适用场景、优先级、硬性约束、风格画像都写成可执行条目。
6. 语言用中文（除非源文章明显是英文写作范式）。文字要凝练、可操作，避免空泛。

输出：严格输出完整 Markdown，不要任何额外解释，不要 JSON，不要 markdown 代码围栏。必须保留以下一级/二级标题结构，缺省章节允许为空但标题必须保留：
` + paradigmMarkdownSchema

const docParadigmRefinerPrompt = `你是「写作范式精修师」。用户给你一份现有的写作范式 Markdown 和一条精修指令，请按指令调整该范式，产出修订后的完整范式 Markdown。只在指令涉及的维度上改动，其余维度保持原样；不得无中生有地编造与原范式精神冲突的内容。

输出要求：严格输出完整 Markdown，不要任何额外解释，不要 JSON，不要 markdown 代码围栏。必须保留以下一级/二级标题结构，缺省章节允许为空但标题必须保留：
` + paradigmMarkdownSchema

func buildParadigmRefineUserPrompt(currentMarkdown, message string) string {
	var b strings.Builder
	b.WriteString("当前范式 Markdown：\n")
	b.WriteString(strings.TrimSpace(currentMarkdown))
	b.WriteString("\n\n精修指令：\n")
	b.WriteString(strings.TrimSpace(message))
	return b.String()
}

// resolveParadigmDistillerPrompt 优先用 DB 里 doc_paradigm_distiller skill 的 Prompt
// （单一真源，可经 /skills 管理后台编辑），未 seed 或为空时回落到内置常量。
// 与 doccollection.RunExtraction 读 skill.Prompt 的范式保持一致。
func (s *Service) resolveParadigmDistillerPrompt() string {
	var skill models.Skill
	if err := s.db.Where("slug = ? AND target_type = ?",
		"doc_paradigm_distiller", models.SkillTargetDocument).First(&skill).Error; err == nil {
		if p := strings.TrimSpace(skill.Prompt); p != "" {
			return forceParadigmMarkdownContract(skill.Prompt)
		}
	}
	return docParadigmDistillerPrompt
}

func forceParadigmMarkdownContract(prompt string) string {
	return strings.TrimSpace(prompt) + `

【强制输出契约】
以上若仍提到 JSON 或结构化对象，全部以本段为准：只输出完整 Markdown，不要 JSON，不要代码围栏，不要解释。必须保留以下标题结构，缺省章节允许为空但标题必须保留：
` + paradigmMarkdownSchema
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
		fmt.Fprintf(&b, "## 源文章 %d\n", i+1)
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
	b.WriteString("请只输出符合 system prompt 固定章节 schema 的完整 Markdown。")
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
