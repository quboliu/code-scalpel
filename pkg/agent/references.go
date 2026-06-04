package agent

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 结构化 @ 引用 + / 命令 的 code-agent 表面后端水合（ADR 0015 §四 / §八 / 03 §A.5）。
//
// 本文件镜像 pkg/api/drawchat/references.go 的 resolver 行为（owner 校验 + 按 kind
// 分类水合 + 预算截断 + loadCommandSkillPrompt 的 arm-the-turn），但落在 pkg/agent
// 内、不依赖 drawchat 的 SSE ChatEvent 通道——code-agent 走 AgentLoop，注入上下文
// 直接拌进本轮 user query 即可。切片 2 若后续抽出共享 refresolve 包，本文件可整体迁移。
//
// 契约（与 drawchat 同形，前后端 kind 字符串一致）：
//   - codeset           → Project，不 inline 整库，只注 project_id 句柄（让 agent 走检索工具）
//   - diagram_set       → DiagramSet，inline 图源码（限额）
//   - document          → Document，inline markdown（限额）
//   - writing_paradigm  → DocumentTemplate，inline 默认版本 body_markdown（限额）
//   - diagram_paradigm  → DiagramTemplate，inline 默认版本 body_markdown（限额）
//   - file              → Project Space markdown file，inline 当前版本正文（限额）
//
// code-agent 注册表 v1 只暴露 codeset / diagram_set 两类（前端 codeRegistry），但
// resolver 对全部 kind 做处理以保持与冻结契约一致、向后兼容（加法式）。

// Reference 是一条结构化 @ 引用（03 §A.2 冻结契约，JSON 键与 drawchat.Reference 一致）。
type Reference struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Label string `json:"label,omitempty"`
}

// CommandInvocation 是 / 命令的结构化负载（03 §A.2 冻结契约，键与 drawchat 一致）。
type CommandInvocation struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

// Reference kind 枚举（03 §A.1，前后端必须一致）。
const (
	refKindCodeset         = "codeset"
	refKindDiagramSet      = "diagram_set"
	refKindDocument        = "document"
	refKindWritingParadigm = "writing_paradigm"
	refKindDiagramParadigm = "diagram_paradigm"
	refKindFile            = "file"
)

// 分类水合预算（与 drawchat 同：rune 计数作代理度量，保守且零依赖）。
const (
	refPerItemCharBudget = 6000
	refTotalCharBudget   = 16000
)

// resolveReferenceContext 把本轮结构化 @ 引用按 kind 分类水合为一段注入文本。
// 返回空串表示无可注入内容（无引用 / 全部 owner 校验失败 / 无 DB）。
//
// owner 校验坐实 Fork-first：每条 ref 必属 userID，否则丢弃 + 记日志。
func resolveReferenceContext(db *gorm.DB, userID uuid.UUID, refs []Reference) string {
	if db == nil || len(refs) == 0 {
		return ""
	}

	var b strings.Builder
	used := 0 // 已累计 inline 的字符数（句柄不计）

	for _, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			continue
		}

		title, body, isHandle, err := resolveOneReference(db, userID, kind, id)
		if err != nil {
			slog.Warn("agent: drop composer reference",
				"kind", kind, "id", id, "user_id", userID, "error", err)
			continue
		}

		if isHandle {
			// codeset：只注 project_id 句柄，绝不 inline 整库（ADR 0015 §四）。
			fmt.Fprintf(&b, "- [%s] %s（project_id=%s）—— 大资源，未 inline；"+
				"如需其代码内容请用 codeset 检索 / 图谱工具按需查询。\n", kind, title, id)
			continue
		}

		body = strings.TrimSpace(body)
		if body == "" {
			fmt.Fprintf(&b, "- [%s] %s —— （正文为空）\n", kind, title)
			continue
		}

		if used >= refTotalCharBudget {
			fmt.Fprintf(&b, "- [%s] %s —— （已达本轮引用注入总额上限，正文省略）\n", kind, title)
			continue
		}

		clipped, truncated := refClipByBudget(body, refPerItemCharBudget, refTotalCharBudget-used)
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
// isHandle=true（codeset）表示不 inline 正文，body 为空。
func resolveOneReference(db *gorm.DB, userID uuid.UUID, kind, id string) (title, body string, isHandle bool, err error) {
	switch kind {
	case refKindCodeset:
		title, err = lookupOwnedProjectName(db, userID, id)
		return title, "", true, err
	case refKindDiagramSet:
		return lookupOwnedDiagramSet(db, userID, id)
	case refKindDocument:
		return lookupOwnedDocument(db, userID, id)
	case refKindWritingParadigm:
		return lookupWritingParadigmBody(db, userID, id)
	case refKindDiagramParadigm:
		return lookupDiagramParadigmBody(db, userID, id)
	case refKindFile:
		return lookupOwnedSpaceMarkdownFile(db, userID, id)
	default:
		return "", "", false, fmt.Errorf("未知引用类型: %s", kind)
	}
}

// lookupOwnedProjectName 校验 project 属于 userID 并返回名称（codeset 句柄）。
func lookupOwnedProjectName(db *gorm.DB, userID uuid.UUID, id string) (string, error) {
	pid, err := uuid.Parse(id)
	if err != nil {
		return "", fmt.Errorf("project id 非法 UUID")
	}
	var p models.Project
	if err := db.Select("id", "name", "owner_id").
		Where("id = ? AND owner_id = ?", pid, userID).
		First(&p).Error; err != nil {
		return "", fmt.Errorf("project 不属于当前用户或不存在: %w", err)
	}
	return p.Name, nil
}

// lookupOwnedDiagramSet 校验图集对 userID 可见并返回名称 + 图源码。
// 可见集合与 Cody 候选保持一致：自有图集 + 平台 builtin 图集；不包含他人
// published 图集，避免 @ 候选绕过 Fork-first。
func lookupOwnedDiagramSet(db *gorm.DB, userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	did, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("diagram_set id 非法 UUID")
	}
	var d models.DiagramSet
	if e := db.Select("id", "name", "source", "owner_id", "source_kind").
		Where("id = ? AND (owner_id = ? OR source_kind = ?)", did, userID, models.DiagramSourceBuiltin).
		First(&d).Error; e != nil {
		return "", "", false, fmt.Errorf("diagram_set 不可见或不存在: %w", e)
	}
	return d.Name, d.Source, false, nil
}

// lookupOwnedDocument 校验文档属于 userID（created_by + collection.owner_id 双重判定）
// 并返回标题 + markdown。
func lookupOwnedDocument(db *gorm.DB, userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	docID, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("document id 非法 UUID")
	}
	var doc models.Document
	if e := db.Table("documents").
		Select("documents.title, documents.markdown").
		Joins("JOIN document_collections dc ON dc.id = documents.collection_id").
		Where("documents.id = ? AND documents.created_by = ? AND dc.owner_id = ?", docID, userID, userID).
		First(&doc).Error; e != nil {
		return "", "", false, fmt.Errorf("document 不属于当前用户或不存在: %w", e)
	}
	return doc.Title, doc.Markdown, false, nil
}

// lookupWritingParadigmBody 校验写作范式版本对 userID 可见并返回名称 + body_markdown。
// 前端候选 id 是 document_template_versions.id（见 Cody registry）；为兼容历史
// 引用，若按版本 ID 查不到，再按 document_templates.id 取默认版本。
func lookupWritingParadigmBody(db *gorm.DB, userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	vid, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("writing_paradigm id 非法 UUID")
	}
	type versionRow struct {
		Name         string
		BodyMarkdown string
		VersionNo    int
	}
	var row versionRow
	e = db.Table("document_template_versions v").
		Select("t.name AS name, v.body_markdown AS body_markdown, v.version_no AS version_no").
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ?", vid, models.DocumentTemplateStatusActive).
		Where("t.status <> ?", models.DocumentTemplateStatusArchived).
		Where("t.visibility = ? OR t.owner_id = ?", models.DocumentTemplateVisibilitySystem, userID).
		First(&row).Error
	if e == nil {
		return fmt.Sprintf("%s v%d", row.Name, row.VersionNo), row.BodyMarkdown, false, nil
	}
	if !errors.Is(e, gorm.ErrRecordNotFound) {
		return "", "", false, fmt.Errorf("writing_paradigm 不可见或不存在: %w", e)
	}

	var t models.DocumentTemplate
	if e := db.Where("id = ? AND status <> ?", vid, models.DocumentTemplateStatusArchived).
		Where("visibility = ? OR owner_id = ?", models.DocumentTemplateVisibilitySystem, userID).
		First(&t).Error; e != nil {
		return "", "", false, fmt.Errorf("writing_paradigm 不可见或不存在: %w", e)
	}
	return t.Name, defaultDocTemplateBody(db, &t), false, nil
}

// defaultDocTemplateBody 取写作范式默认版本（优先 DefaultVersionID，否则最新活跃版本）
// 的 body_markdown。查不到返回空串。
func defaultDocTemplateBody(db *gorm.DB, t *models.DocumentTemplate) string {
	var v models.DocumentTemplateVersion
	if t.DefaultVersionID != nil {
		if err := db.Select("body_markdown").
			Where("id = ? AND template_id = ?", *t.DefaultVersionID, t.ID).
			First(&v).Error; err == nil {
			return v.BodyMarkdown
		}
	}
	if err := db.Select("body_markdown").
		Where("template_id = ? AND status = ?", t.ID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").First(&v).Error; err != nil {
		return ""
	}
	return v.BodyMarkdown
}

// lookupDiagramParadigmBody 校验图范式（diagram_templates）对 userID 可见并返回
// 名称 + 默认版本 body_markdown。可见性与 diagramparadigm service 的
// findVisibleTemplate 保持一致：system 或 owner_id 匹配，且未归档。
func lookupDiagramParadigmBody(db *gorm.DB, userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	tid, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("diagram_paradigm id 非法 UUID")
	}
	var t models.DiagramTemplate
	if e := db.Where("id = ? AND status <> ?", tid, models.DiagramTemplateStatusArchived).
		Where("visibility = ? OR owner_id = ?", models.DiagramTemplateVisibilitySystem, userID).
		First(&t).Error; e != nil {
		return "", "", false, fmt.Errorf("diagram_paradigm 不可见或不存在: %w", e)
	}
	return t.Name, defaultDiagramTemplateBody(db, &t), false, nil
}

// defaultDiagramTemplateBody 取图范式默认版本的 body_markdown（同写作范式逻辑）。
func defaultDiagramTemplateBody(db *gorm.DB, t *models.DiagramTemplate) string {
	var v models.DiagramTemplateVersion
	if t.DefaultVersionID != nil {
		if err := db.Select("body_markdown").
			Where("id = ? AND template_id = ?", *t.DefaultVersionID, t.ID).
			First(&v).Error; err == nil {
			return v.BodyMarkdown
		}
	}
	if err := db.Select("body_markdown").
		Where("template_id = ? AND status = ?", t.ID, models.DiagramTemplateStatusActive).
		Order("version_no DESC").First(&v).Error; err != nil {
		return ""
	}
	return v.BodyMarkdown
}

// lookupOwnedSpaceMarkdownFile 校验 Space markdown file 属于 userID 并返回当前版本正文。
func lookupOwnedSpaceMarkdownFile(db *gorm.DB, userID uuid.UUID, id string) (title, body string, isHandle bool, err error) {
	fid, e := uuid.Parse(id)
	if e != nil {
		return "", "", false, fmt.Errorf("file id 非法 UUID")
	}
	type fileRow struct {
		Name        string
		ProjectName string
		Path        string
		ContentText string
		InlineData  []byte
	}
	var row fileRow
	if e := db.Table("project_space_items psi").
		Select("psi.name AS name, p.name AS project_name, psi.path AS path, psr.content_text AS content_text, psb.inline_data AS inline_data").
		Joins("JOIN projects p ON p.id = psi.project_id AND p.deleted_at IS NULL").
		Joins("LEFT JOIN project_space_revisions psr ON psr.id = psi.current_revision_id AND psr.deleted_at IS NULL").
		Joins("LEFT JOIN project_space_blobs psb ON psb.id = psr.blob_id AND psb.deleted_at IS NULL").
		Where("psi.id = ? AND psi.owner_id = ? AND psi.item_type = ? AND psi.file_kind = ? AND psi.deleted_at IS NULL",
			fid, userID, models.SpaceItemTypeFile, models.SpaceFileKindMarkdown).
		First(&row).Error; e != nil {
		return "", "", false, fmt.Errorf("file 不属于当前用户或不存在: %w", e)
	}
	body = row.ContentText
	if strings.TrimSpace(body) == "" && len(row.InlineData) > 0 {
		body = string(row.InlineData)
	}
	title = row.Name
	if row.ProjectName != "" || row.Path != "" {
		title = fmt.Sprintf("%s（%s · %s）", row.Name, row.ProjectName, row.Path)
	}
	return title, body, false, nil
}

// loadCommandSkillPrompt 按 command.skill_slug 载入领域命令 skill 的 prompt
// （arm-the-turn，ADR 0015 §八）。只接 active 且对 userID 可见（system 或自有）的 skill，
// 避免越权拉别人的私有 skill。查不到 / 无 prompt 返回空串。
func loadCommandSkillPrompt(db *gorm.DB, userID uuid.UUID, slug string) string {
	if db == nil {
		return ""
	}
	slug = strings.TrimSpace(slug)
	if slug == "" {
		return ""
	}
	var sk models.Skill
	err := db.
		Where("slug = ? AND status = ?", slug, models.SkillStatusActive).
		Where("visibility = ? OR owner_id = ?", models.SkillVisibilitySystem, userID).
		First(&sk).Error
	if err != nil {
		slog.Warn("agent: command skill not found or not visible",
			"slug", slug, "user_id", userID, "error", err)
		return ""
	}
	return strings.TrimSpace(sk.Prompt)
}

// refClipByBudget 把 s 按 rune 截断到 min(perItem, remaining) 的上限内。
func refClipByBudget(s string, perItem, remaining int) (string, bool) {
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

// composeAskQuery 把 @ 引用注入上下文 + / 命令 skill prompt 拌进本轮 user query
// （arm-the-turn）。无注入则原样返回 query。注入块用清晰分隔标注，便于 LLM 区分
// 「附加上下文」与「用户问题」。
func composeAskQuery(db *gorm.DB, userID uuid.UUID, query string, refs []Reference, command *CommandInvocation) string {
	var blocks []string

	if command != nil {
		if prompt := loadCommandSkillPrompt(db, userID, command.SkillSlug); prompt != "" {
			blocks = append(blocks, "【本轮命令指引（/"+strings.TrimSpace(command.SkillSlug)+"）】\n"+prompt)
		}
	}

	if refCtx := resolveReferenceContext(db, userID, refs); refCtx != "" {
		blocks = append(blocks, "【本轮引用的资源（@）】\n"+refCtx)
	}

	if len(blocks) == 0 {
		return query
	}
	blocks = append(blocks, "【用户问题】\n"+query)
	return strings.Join(blocks, "\n\n")
}

type displayReferenceSummary struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
}

type displayCommandSummary struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

type displayMessageMetadata struct {
	References []displayReferenceSummary `json:"references,omitempty"`
	Command    *displayCommandSummary    `json:"command,omitempty"`
}

const (
	composerCommandMarker = "【本轮命令指引（/"
	composerRefsMarker    = "【本轮引用的资源（@）】"
	composerUserMarker    = "【用户问题】"
)

// displayTextAndMetadataFromComposedQuery projects a composeAskQuery() string back
// into a human-readable user bubble plus compact display metadata. It deliberately
// does not change the stored full-fidelity message: LoadHistory still replays the
// hydrated context to the model, while Cody history no longer expands the resource
// body into the visible transcript.
func displayTextAndMetadataFromComposedQuery(text string) (string, string) {
	userIdx := strings.LastIndex(text, composerUserMarker)
	if userIdx < 0 {
		return text, "{}"
	}

	prefix := text[:userIdx]
	if !strings.Contains(prefix, composerRefsMarker) && !strings.Contains(prefix, composerCommandMarker) {
		return text, "{}"
	}

	display := text[userIdx+len(composerUserMarker):]
	display = strings.TrimPrefix(display, "\n")
	display = strings.TrimSpace(display)

	meta := displayMessageMetadata{
		References: extractDisplayReferenceSummaries(prefix),
		Command:    extractDisplayCommandSummary(prefix),
	}
	raw, err := json.Marshal(meta)
	if err != nil || string(raw) == "{}" {
		return display, "{}"
	}
	return display, string(raw)
}

func extractDisplayCommandSummary(text string) *displayCommandSummary {
	idx := strings.Index(text, composerCommandMarker)
	if idx < 0 {
		return nil
	}
	rest := text[idx+len(composerCommandMarker):]
	end := strings.Index(rest, "）】")
	if end < 0 {
		return nil
	}
	slug := strings.TrimSpace(rest[:end])
	if slug == "" {
		return nil
	}
	return &displayCommandSummary{SkillSlug: slug}
}

func extractDisplayReferenceSummaries(text string) []displayReferenceSummary {
	idx := strings.Index(text, composerRefsMarker)
	if idx < 0 {
		return nil
	}
	section := text[idx+len(composerRefsMarker):]
	var out []displayReferenceSummary
	seen := map[string]bool{}
	for _, rawLine := range strings.Split(section, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" {
			continue
		}
		var kind, label string
		switch {
		case strings.HasPrefix(line, "## ["):
			kind, label = parseDisplayReferenceLine(strings.TrimPrefix(line, "## "))
		case strings.HasPrefix(line, "- ["):
			kind, label = parseDisplayReferenceLine(strings.TrimPrefix(line, "- "))
		default:
			continue
		}
		if kind == "" || label == "" {
			continue
		}
		key := kind + ":" + label
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, displayReferenceSummary{Kind: kind, Label: label})
	}
	return out
}

func parseDisplayReferenceLine(line string) (kind, label string) {
	if !strings.HasPrefix(line, "[") {
		return "", ""
	}
	endKind := strings.Index(line, "]")
	if endKind < 0 {
		return "", ""
	}
	kind = strings.TrimSpace(line[1:endKind])
	label = strings.TrimSpace(line[endKind+1:])
	for _, sep := range []string{"——", "（project_id=", " -- "} {
		if i := strings.Index(label, sep); i >= 0 {
			label = strings.TrimSpace(label[:i])
		}
	}
	return kind, label
}
