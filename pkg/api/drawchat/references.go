package drawchat

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 结构化 @ 引用按 kind 分类水合的预算（ADR 0015 §四 / 03 §A.5）。
//
// 以字符（rune 计数）作为代理度量，不做精确 token 计数：drawchat 直接走
// provider.Complete，没有现成 tokenizer，按字符截断保守且零依赖。中文约
// 1 char ≈ 1 token，英文约 4 char ≈ 1 token，单条 6000 / 总额 16000 字符
// 对小资源（图源码 / 范式正文 / 单篇文档）足够，又不至于挤爆 context。
const (
	perItemCharBudget = 6000
	totalCharBudget   = 16000
)

// resolveReferences 把本轮结构化 @ 引用按 kind 分类水合为一段注入上下文文本，
// 并对每条引用发一个 agent.tool_use 事件让 inspector 看到 agent 实际拿到了什么。
//
// 行为契约（03 §A.5）：
//   - 先 owner 校验：每条 ref 必属 userID（否则丢弃 + 记日志），坐实 Fork-first。
//   - diagram_set / writing_paradigm / diagram_paradigm：取正文限额 inline。
//   - document：取 markdown 限额 inline。
//   - codeset：不 inline，只注 project id 句柄（让 agent 走 codeset 检索工具）。
//   - 单条超 perItemCharBudget 截断 + 标注；累计超 totalCharBudget 后续条目跳过。
//
// 返回的字符串为空表示无可注入内容（无引用 / 全部校验失败）。
func (s *Service) resolveReferences(ctx context.Context, userID uuid.UUID, refs []Reference, out chan<- ChatEvent) string {
	if len(refs) == 0 {
		return ""
	}

	var b strings.Builder
	used := 0 // 已累计注入的字符数（仅统计 inline 正文，句柄不计）

	for i, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			continue
		}

		// 校验 owner + 取正文（codeset 走句柄分支，不读正文）。
		title, body, isHandle, err := s.resolveOneReference(userID, kind, id)
		if err != nil {
			slog.Warn("drawchat: drop reference",
				"kind", kind, "id", id, "user_id", userID, "error", err)
			continue
		}

		// inspector 可见性：每条成功解析的引用发一个 tool_use 事件。
		out <- ChatEvent{Type: "agent.tool_use", Data: map[string]any{
			"id":   fmt.Sprintf("ref-%d", i),
			"name": "resolve_reference",
			"args": map[string]string{"kind": kind, "id": id, "label": ref.Label},
		}}

		if isHandle {
			// codeset：只注 project id 句柄，绝不 inline 整库（ADR 0015 §四）。
			fmt.Fprintf(&b, "- [%s] %s（project_id=%s）—— 大资源，未 inline；"+
				"如需其代码内容请用 codeset 检索工具按需查询。\n", kind, title, id)
			continue
		}

		body = strings.TrimSpace(body)
		if body == "" {
			fmt.Fprintf(&b, "- [%s] %s —— （正文为空）\n", kind, title)
			continue
		}

		// 总额预算：已超则后续条目只记标注，不再 inline 正文。
		if used >= totalCharBudget {
			fmt.Fprintf(&b, "- [%s] %s —— （已达本轮引用注入总额上限，正文省略）\n", kind, title)
			continue
		}

		clipped, truncated := clipByBudget(body, perItemCharBudget, totalCharBudget-used)
		used += len([]rune(clipped))

		fmt.Fprintf(&b, "\n## [%s] %s\n", kind, title)
		b.WriteString(clipped)
		if truncated {
			b.WriteString("\n…（正文超长，已截断）")
		}
		b.WriteString("\n")
	}

	resolved := strings.TrimSpace(b.String())
	if resolved == "" {
		return ""
	}
	return resolved
}

// resolveOneReference 校验 owner 并取一条引用的标题 + 正文。
//   - isHandle=true 表示该 kind 不 inline 正文（codeset），body 为空。
//   - 任何 owner 校验失败 / 查不到 / id 非法都返回 error，由调用方丢弃。
func (s *Service) resolveOneReference(userID uuid.UUID, kind, id string) (title, body string, isHandle bool, err error) {
	switch kind {
	case RefKindCodeset:
		// codeset：校验 owner 后只回标题，正文走句柄不 inline。
		title, err = s.lookupOwnedProjectName(userID, id)
		return title, "", true, err

	case RefKindDiagramSet:
		return s.lookupOwnedDiagramSet(userID, id)

	case RefKindDocument:
		return s.lookupOwnedDocument(userID, id)

	case RefKindWritingParadigm:
		return s.lookupWritingParadigmBody(userID, id)

	case RefKindDiagramParadigm:
		return s.lookupDiagramParadigmBody(userID, id)

	default:
		return "", "", false, fmt.Errorf("未知引用类型: %s", kind)
	}
}

// lookupOwnedProjectName 校验 project 属于 userID 并返回其名称（codeset 句柄）。
func (s *Service) lookupOwnedProjectName(userID uuid.UUID, id string) (string, error) {
	if s.db == nil {
		return "", fmt.Errorf("无 DB 句柄")
	}
	pid, err := uuid.Parse(id)
	if err != nil {
		return "", fmt.Errorf("project id 非法 UUID")
	}
	var p models.Project
	if err := s.db.Select("id", "name", "owner_id").
		Where("id = ? AND owner_id = ?", pid, userID).
		First(&p).Error; err != nil {
		return "", fmt.Errorf("project 不属于当前用户或不存在: %w", err)
	}
	return p.Name, nil
}

// lookupOwnedDiagramSet 校验图集属于 userID 并返回名称 + 图源码。
func (s *Service) lookupOwnedDiagramSet(userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	if s.db == nil {
		return "", "", false, fmt.Errorf("无 DB 句柄")
	}
	did, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("diagram_set id 非法 UUID")
	}
	var d models.DiagramSet
	if e := s.db.Select("id", "name", "source", "owner_id").
		Where("id = ? AND owner_id = ?", did, userID).
		First(&d).Error; e != nil {
		return "", "", false, fmt.Errorf("diagram_set 不属于当前用户或不存在: %w", e)
	}
	return d.Name, d.Source, false, nil
}

// lookupOwnedDocument 校验文档属于 userID（owner = 文档所在 collection 的 owner，
// 通过 created_by + collection.owner_id 双重判定）并返回标题 + markdown。
func (s *Service) lookupOwnedDocument(userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	if s.db == nil {
		return "", "", false, fmt.Errorf("无 DB 句柄")
	}
	docID, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("document id 非法 UUID")
	}
	var doc models.Document
	if e := s.db.Table("documents").
		Select("documents.title, documents.markdown").
		Joins("JOIN document_collections dc ON dc.id = documents.collection_id").
		Where("documents.id = ? AND documents.created_by = ? AND dc.owner_id = ?", docID, userID, userID).
		First(&doc).Error; e != nil {
		return "", "", false, fmt.Errorf("document 不属于当前用户或不存在: %w", e)
	}
	return doc.Title, doc.Markdown, false, nil
}

// lookupWritingParadigmBody 校验写作范式（document_templates）对 userID 可见
// （owner 自有；Fork-first 下 @ 候选只列自有，system 内置不参与 @ 列举，但此处
// 仍按 owner 严校以坐实归属）并返回名称 + 默认版本 body_markdown。
func (s *Service) lookupWritingParadigmBody(userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	if s.db == nil {
		return "", "", false, fmt.Errorf("无 DB 句柄")
	}
	tid, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("writing_paradigm id 非法 UUID")
	}
	var t models.DocumentTemplate
	if e := s.db.Where("id = ? AND owner_id = ?", tid, userID).First(&t).Error; e != nil {
		return "", "", false, fmt.Errorf("writing_paradigm 不属于当前用户或不存在: %w", e)
	}
	body = s.defaultDocTemplateBody(&t)
	return t.Name, body, false, nil
}

// defaultDocTemplateBody 取写作范式默认版本（优先 DefaultVersionID，否则最新活跃版本）
// 的 body_markdown。查不到返回空串（调用方按空正文处理）。
func (s *Service) defaultDocTemplateBody(t *models.DocumentTemplate) string {
	var v models.DocumentTemplateVersion
	if t.DefaultVersionID != nil {
		if err := s.db.Select("body_markdown").
			Where("id = ? AND template_id = ?", *t.DefaultVersionID, t.ID).
			First(&v).Error; err == nil {
			return v.BodyMarkdown
		}
	}
	if err := s.db.Select("body_markdown").
		Where("template_id = ? AND status = ?", t.ID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").First(&v).Error; err != nil {
		return ""
	}
	return v.BodyMarkdown
}

// lookupDiagramParadigmBody 校验图范式（diagram_templates）对 userID 可见（owner 自有）
// 并返回名称 + 默认版本 body_markdown。
func (s *Service) lookupDiagramParadigmBody(userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	if s.db == nil {
		return "", "", false, fmt.Errorf("无 DB 句柄")
	}
	tid, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("diagram_paradigm id 非法 UUID")
	}
	var t models.DiagramTemplate
	if e := s.db.Where("id = ? AND owner_id = ?", tid, userID).First(&t).Error; e != nil {
		return "", "", false, fmt.Errorf("diagram_paradigm 不属于当前用户或不存在: %w", e)
	}
	body = s.defaultDiagramTemplateBody(&t)
	return t.Name, body, false, nil
}

// defaultDiagramTemplateBody 取图范式默认版本的 body_markdown（同写作范式逻辑）。
func (s *Service) defaultDiagramTemplateBody(t *models.DiagramTemplate) string {
	var v models.DiagramTemplateVersion
	if t.DefaultVersionID != nil {
		if err := s.db.Select("body_markdown").
			Where("id = ? AND template_id = ?", *t.DefaultVersionID, t.ID).
			First(&v).Error; err == nil {
			return v.BodyMarkdown
		}
	}
	if err := s.db.Select("body_markdown").
		Where("template_id = ? AND status = ?", t.ID, models.DiagramTemplateStatusActive).
		Order("version_no DESC").First(&v).Error; err != nil {
		return ""
	}
	return v.BodyMarkdown
}

// loadCommandSkillPrompt 按 command.skill_slug 载入领域命令 skill 的 prompt
// （arm-the-turn，ADR 0015 §八）。只接 active 且对 userID 可见（system 或自有）
// 的 skill，避免越权拉别人的私有 skill。查不到 / 无 prompt 返回空串。
func (s *Service) loadCommandSkillPrompt(userID uuid.UUID, slug string) string {
	if s.db == nil {
		return ""
	}
	slug = strings.TrimSpace(slug)
	if slug == "" {
		return ""
	}
	var sk models.Skill
	err := s.db.
		Where("slug = ? AND status = ?", slug, models.SkillStatusActive).
		Where("visibility = ? OR owner_id = ?", models.SkillVisibilitySystem, userID).
		First(&sk).Error
	if err != nil {
		slog.Warn("drawchat: command skill not found or not visible",
			"slug", slug, "user_id", userID, "error", err)
		return ""
	}
	return strings.TrimSpace(sk.Prompt)
}

// clipByBudget 把 s 按 rune 截断到 min(perItem, remaining) 的上限内。
// 返回截断后的串与是否发生截断。remaining<=0 时按 perItem 单条上限处理。
func clipByBudget(s string, perItem, remaining int) (string, bool) {
	limit := perItem
	if remaining > 0 && remaining < limit {
		limit = remaining
	}
	if limit < 0 {
		limit = 0
	}
	r := []rune(s)
	if len(r) <= limit {
		return s, false
	}
	return string(r[:limit]), true
}
