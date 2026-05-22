package agent

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const projectProfileCardSkillSlug = "project_profile_card"

func sanitizeProjectProfileCardMarkdown(report string) string {
	cleaned := strings.TrimSpace(strings.TrimPrefix(report, "\ufeff"))
	cleaned = stripWholeMarkdownFence(cleaned)
	cleaned = stripProfileCardPreamble(cleaned)
	return strings.TrimSpace(cleaned)
}

func validateProjectProfileCardMarkdown(report, outputLanguage string) error {
	first := firstNonBlankLine(strings.Split(report, "\n"))
	if first == -1 {
		return errors.New("profile card content is empty")
	}
	lines := strings.Split(report, "\n")
	if !isMarkdownHeading(strings.TrimSpace(lines[first])) {
		return fmt.Errorf("profile card must start with a markdown heading")
	}
	if containsProfileCardPreambleNoise(report) {
		return fmt.Errorf("profile card still contains conversational preamble")
	}
	if isEnglishLocale(outputLanguage) && looksLikeChineseProse(report) {
		return fmt.Errorf("profile-card.en.md appears to contain Chinese prose")
	}
	return nil
}

func buildProjectProfileCardRetryPrompt(basePrompt, outputLanguage string, validationErr error) string {
	var b strings.Builder
	b.WriteString(basePrompt)
	b.WriteString("\n\n硬性格式修正要求：\n")
	b.WriteString("- 上一次生成结果未通过系统校验，原因：")
	b.WriteString(validationErr.Error())
	b.WriteString("。\n")
	b.WriteString("- 必须只输出最终 Markdown 文档正文，第一行必须是一级标题，例如 `# Project Profile` 或 `# 项目画像`。\n")
	b.WriteString("- 禁止任何对话式前缀、确认语、执行说明、致谢、代码围栏或“以下是/Here is/Sure”等包装语。\n")
	if isEnglishLocale(outputLanguage) {
		b.WriteString("- 本次是英文版 profile-card.en.md：除代码标识符、包名、函数名、路径和引用原文外，所有标题、段落、表格字段和建议必须使用英文；不要写中文说明。\n")
	} else {
		b.WriteString("- 本次是中文版 profile-card.md：除代码标识符、包名、函数名、路径和引用原文外，所有标题、段落、表格字段和建议必须使用中文。\n")
	}
	return b.String()
}

func stripWholeMarkdownFence(markdown string) string {
	lines := strings.Split(markdown, "\n")
	first := firstNonBlankLine(lines)
	last := lastNonBlankLine(lines)
	if first == -1 || last == -1 || first >= last {
		return markdown
	}
	if !strings.HasPrefix(strings.TrimSpace(lines[first]), "```") {
		return markdown
	}
	if strings.TrimSpace(lines[last]) != "```" {
		return markdown
	}
	return strings.TrimSpace(strings.Join(lines[first+1:last], "\n"))
}

func stripProfileCardPreamble(markdown string) string {
	lines := strings.Split(markdown, "\n")
	heading := firstMarkdownHeadingLine(lines)
	if heading > 0 && canDropProfileCardPreamble(lines[:heading]) {
		return strings.Join(lines[heading:], "\n")
	}

	start := 0
	for start < len(lines) {
		line := strings.TrimSpace(lines[start])
		if line == "" || isConversationalPreamble(line) || isMarkdownHorizontalRule(line) {
			start++
			continue
		}
		break
	}
	return strings.Join(lines[start:], "\n")
}

func canDropProfileCardPreamble(lines []string) bool {
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || isMarkdownHorizontalRule(trimmed) || isConversationalPreamble(trimmed) {
			continue
		}
		return false
	}
	return true
}

func firstMarkdownHeadingLine(lines []string) int {
	for i, line := range lines {
		if isMarkdownHeading(strings.TrimSpace(line)) {
			return i
		}
	}
	return -1
}

func isMarkdownHeading(line string) bool {
	if line == "" || line[0] != '#' {
		return false
	}
	level := 0
	for level < len(line) && line[level] == '#' {
		level++
	}
	return level <= 6 && level < len(line) && line[level] == ' '
}

func isMarkdownHorizontalRule(line string) bool {
	return line == "---" || line == "***" || line == "___"
}

func isConversationalPreamble(line string) bool {
	trimmed := strings.TrimLeft(strings.TrimSpace(line), "> \t")
	lower := strings.ToLower(trimmed)
	if strings.HasPrefix(trimmed, "好的，") ||
		strings.HasPrefix(trimmed, "好的,") ||
		trimmed == "好的" ||
		strings.HasPrefix(trimmed, "当然，") ||
		strings.HasPrefix(trimmed, "当然,") ||
		trimmed == "当然" ||
		strings.HasPrefix(trimmed, "遵照") ||
		(strings.HasPrefix(trimmed, "作为") && strings.Contains(trimmed, "报告生成器")) ||
		strings.HasPrefix(trimmed, "我将根据") {
		return true
	}
	if strings.HasPrefix(trimmed, "以下是") || strings.HasPrefix(trimmed, "下面是") {
		return strings.Contains(trimmed, "根据") ||
			strings.Contains(trimmed, "遵照") ||
			strings.Contains(trimmed, "指示") ||
			(strings.Contains(trimmed, "生成") && (strings.Contains(trimmed, "报告") || strings.Contains(trimmed, "文章") || strings.Contains(trimmed, "文档")))
	}
	if strings.HasPrefix(trimmed, "这是根据") ||
		strings.HasPrefix(trimmed, "根据提供") ||
		strings.HasPrefix(trimmed, "根据您提供") {
		return strings.Contains(trimmed, "分析数据") ||
			strings.Contains(trimmed, "工具结果") ||
			strings.Contains(trimmed, "生成")
	}
	return strings.HasPrefix(lower, "sure,") ||
		strings.HasPrefix(lower, "certainly,") ||
		strings.HasPrefix(lower, "here is the") ||
		strings.HasPrefix(lower, "here's the") ||
		strings.HasPrefix(lower, "below is the") ||
		strings.HasPrefix(lower, "as requested") ||
		strings.HasPrefix(lower, "based on the provided")
}

func containsProfileCardPreambleNoise(markdown string) bool {
	checked := 0
	for _, line := range strings.Split(markdown, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || isMarkdownHeading(trimmed) || isMarkdownHorizontalRule(trimmed) {
			continue
		}
		checked++
		if checked > 3 {
			return false
		}
		if isConversationalPreamble(trimmed) {
			return true
		}
	}
	return false
}

func looksLikeChineseProse(markdown string) bool {
	prose := markdownProseForLanguageCheck(markdown)
	cjk, latin := 0, 0
	for _, r := range prose {
		switch {
		case r >= '\u4e00' && r <= '\u9fff':
			cjk++
		case (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z'):
			latin++
		}
	}
	return cjk >= 10 && cjk*3 > latin
}

func markdownProseForLanguageCheck(markdown string) string {
	lines := strings.Split(markdown, "\n")
	var b strings.Builder
	inFence := false
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "```") {
			inFence = !inFence
			continue
		}
		if inFence || trimmed == "" {
			continue
		}
		b.WriteString(stripInlineCode(trimmed))
		b.WriteByte('\n')
	}
	return b.String()
}

func stripInlineCode(line string) string {
	var b strings.Builder
	inCode := false
	for _, r := range line {
		if r == '`' {
			inCode = !inCode
			continue
		}
		if !inCode {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func isEnglishLocale(outputLanguage string) bool {
	switch strings.ToLower(strings.TrimSpace(outputLanguage)) {
	case "en", "en-us", "en_us":
		return true
	default:
		return false
	}
}

func firstNonBlankLine(lines []string) int {
	for i, line := range lines {
		if strings.TrimSpace(line) != "" {
			return i
		}
	}
	return -1
}

func lastNonBlankLine(lines []string) int {
	for i := len(lines) - 1; i >= 0; i-- {
		if strings.TrimSpace(lines[i]) != "" {
			return i
		}
	}
	return -1
}

func (e *Engine) persistProjectProfileCard(ctx context.Context, sessionID uuid.UUID, projectID string, report string) error {
	session, err := e.store.GetSession(sessionID)
	if err != nil {
		return err
	}
	if !utf8.ValidString(report) {
		return errors.New("profile card content is not valid utf-8")
	}
	pid, err := uuid.Parse(projectID)
	if err != nil {
		return err
	}

	locale := strings.ToLower(session.OutputLanguage)
	filePath := "profile-card.md"
	if locale == "en" || locale == "en-us" {
		locale = "en"
		filePath = "profile-card.en.md"
	} else {
		locale = "zh"
	}

	sum := sha256.Sum256([]byte(report))
	now := time.Now().UTC()

	return e.store.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var project models.Project
		if err := tx.First(&project, "id = ?", pid).Error; err != nil {
			return err
		}

		group, err := ensureProfileGroup(tx, pid)
		if err != nil {
			return err
		}

		item, err := ensureProfileItem(tx, project, session.UserID, group.ID, filePath, locale, now)
		if err != nil {
			return err
		}

		var maxVersion int
		if err := tx.Model(&models.ProjectSpaceRevision{}).
			Where("item_id = ?", item.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersion).Error; err != nil {
			return err
		}

		rev := models.ProjectSpaceRevision{
			ItemID:         item.ID,
			ProjectID:      pid,
			VersionNo:      maxVersion + 1,
			ContentText:    report,
			ContentMeta:    "{}",
			SizeBytes:      int64(len([]byte(report))),
			ChecksumSHA256: hex.EncodeToString(sum[:]),
			Encoding:       "utf-8",
			ChangeSummary:  "生成项目 Profile Card",
			CreatedBy:      session.UserID,
			CreatedAt:      now,
		}
		if err := tx.Create(&rev).Error; err != nil {
			return err
		}

		if err := tx.Model(&models.ProjectSpaceItem{}).Where("id = ?", item.ID).Updates(map[string]any{
			"current_revision_id": rev.ID,
			"updated_by":          session.UserID,
			"updated_at":          now,
			"source_session_id":   session.ID,
			"source_job_id":       session.SourceJobID,
		}).Error; err != nil {
			return err
		}

		updates := map[string]any{
			"status":               models.SpaceProfileStatusReady,
			"latest_session_id":    session.ID,
			"latest_source_job_id": session.SourceJobID,
			"error_message":        "",
			"generated_at":         now,
			"updated_at":           now,
		}
		if session.SourceJobID != nil {
			var job models.Job
			if err := tx.First(&job, "id = ?", *session.SourceJobID).Error; err == nil {
				updates["latest_commit_hash"] = job.CommitHash
			}
		}
		if locale == "en" {
			updates["en_item_id"] = item.ID
			updates["en_revision_id"] = rev.ID
		} else {
			updates["zh_item_id"] = item.ID
			updates["zh_revision_id"] = rev.ID
		}

		var refreshed models.ProjectSpaceProfileGroup
		if err := tx.First(&refreshed, "id = ?", group.ID).Error; err == nil {
			if locale == "en" {
				refreshed.EnItemID = &item.ID
			} else {
				refreshed.ZhItemID = &item.ID
			}
			if refreshed.ZhItemID != nil && refreshed.EnItemID != nil {
				updates["translation_status"] = models.SpaceTranslationFresh
			} else {
				updates["translation_status"] = models.SpaceTranslationMissing
			}
		}

		if err := tx.Model(&models.ProjectSpaceProfileGroup{}).Where("id = ?", group.ID).Updates(updates).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.ProjectSpaceProfileJob{}).
			Where("session_id = ?", session.ID).
			Updates(map[string]any{
				"status":            models.SpaceProfileJobSuccess,
				"last_phase":        models.SpaceProfilePhaseSuccess,
				"last_error":        "",
				"completed_at":      now,
				"last_heartbeat_at": now,
			}).Error; err != nil {
			return err
		}
		return nil
	})
}

func (e *Engine) markProjectProfileCardFailed(ctx context.Context, sessionID uuid.UUID, projectID string) error {
	session, err := e.store.GetSession(sessionID)
	if err != nil {
		return err
	}
	pid, err := uuid.Parse(projectID)
	if err != nil {
		return err
	}
	errMsg := session.ErrorMsg
	if errMsg == "" {
		errMsg = "profile-card generation failed"
	}

	return e.store.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now().UTC()
		if err := tx.Model(&models.ProjectSpaceProfileJob{}).
			Where("session_id = ?", session.ID).
			Updates(map[string]any{
				"status":            models.SpaceProfileJobFailed,
				"last_phase":        models.SpaceProfilePhaseFailed,
				"last_error":        errMsg,
				"completed_at":      now,
				"last_heartbeat_at": now,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&models.ProjectSpaceProfileGroup{}).
			Where("project_id = ? AND profile_role = ?", pid, models.SpaceProfileRoleProject).
			Updates(map[string]any{
				"status":        models.SpaceProfileStatusFailed,
				"error_message": errMsg,
				"updated_at":    now,
			}).Error
	})
}

func (e *Engine) markProjectProfileCardPhase(ctx context.Context, sessionID uuid.UUID, phase string) {
	now := time.Now().UTC()
	if err := e.store.db.WithContext(ctx).Model(&models.ProjectSpaceProfileJob{}).
		Where("session_id = ?", sessionID).
		Updates(map[string]any{
			"last_phase":        phase,
			"last_heartbeat_at": now,
		}).Error; err != nil {
		// Heartbeats are observability best-effort and must not fail the run.
		return
	}
}

func ensureProfileGroup(tx *gorm.DB, projectID uuid.UUID) (*models.ProjectSpaceProfileGroup, error) {
	var group models.ProjectSpaceProfileGroup
	err := tx.Where("project_id = ? AND profile_role = ?", projectID, models.SpaceProfileRoleProject).First(&group).Error
	if err == nil {
		return &group, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	group = models.ProjectSpaceProfileGroup{
		ProjectID:         projectID,
		ProfileRole:       models.SpaceProfileRoleProject,
		Status:            models.SpaceProfileStatusGenerating,
		TranslationStatus: models.SpaceTranslationMissing,
	}
	if err := tx.Create(&group).Error; err != nil {
		return nil, err
	}
	return &group, nil
}

func ensureProfileItem(tx *gorm.DB, project models.Project, userID, groupID uuid.UUID, filePath, locale string, now time.Time) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	err := tx.Where("project_id = ? AND path = ?", project.ID, filePath).First(&item).Error
	if err == nil {
		return &item, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	item = models.ProjectSpaceItem{
		ProjectID:      project.ID,
		OwnerID:        project.OwnerID,
		Path:           filePath,
		Name:           filepath.Base(filePath),
		ItemType:       models.SpaceItemTypeFile,
		FileKind:       models.SpaceFileKindMarkdown,
		MimeType:       "text/markdown; charset=utf-8",
		Extension:      ".md",
		StorageBackend: models.SpaceStorageInline,
		SourceKind:     models.SpaceSourceGenerated,
		ProfileRole:    models.SpaceProfileRoleProject,
		ProfileGroupID: &groupID,
		Locale:         locale,
		Visibility:     models.SpaceVisibilityProject,
		Metadata:       "{}",
		CreatedBy:      userID,
		UpdatedBy:      userID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := tx.Create(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}
