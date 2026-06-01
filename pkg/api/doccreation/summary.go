package doccreation

import (
	"context"
	"encoding/json"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 文档 AI 摘要（见 ADR 0010 / 03-design R5）。
//
// 红线（保存路径安全）：
//   - 生成永远在后台 goroutine，用 context.Background()+超时，绝不复用请求 ctx；
//   - LLM 不可用/失败/空 → 记日志后静默返回，绝不写脏数据、绝不连累保存事务；
//   - attachments 读改写保留其余键（structure/format/reasoning 等），只覆写 summary 两键；
//   - 哈希门控：只在 markdown 内容变化或摘要缺失时才打 LLM，改标题/标签不触发。

const (
	attachmentKeySummary     = "summary"
	attachmentKeySummaryHash = "summary_source_hash"
	docSummaryMaxInputRunes  = 4000
	docSummaryMaxOutputRunes = 600
	docSummaryLLMTimeout     = 60 * time.Second
)

// summaryInflight 去重：同一 document 同时只跑一个生成 goroutine（进程内）。
var summaryInflight sync.Map

const docSummarizerPrompt = `你是文档摘要助手。请为给定文章生成一段 2-3 句的中文摘要，凝练说明这篇文章讲了什么、核心结论或价值是什么，便于读者快速判断是否选它作为写作蒸馏的样本。

要求：
- 直接输出摘要正文，不要任何标题、前缀（如"摘要："）、编号、引号或 Markdown 标记。
- 2-3 句，控制在 120 字以内，客观中立。
- 只依据正文内容，不要编造正文未提及的信息。`

// resolveDocSummarizerPrompt 优先读 DB doc_summarizer skill.Prompt（可后台编辑，单一真源），
// 未 seed 或为空时回落内置常量。对齐 resolveParadigmDistillerPrompt 的范式。
func (s *Service) resolveDocSummarizerPrompt() string {
	var skill models.Skill
	if err := s.db.Where("slug = ? AND target_type = ?",
		"doc_summarizer", models.SkillTargetDocument).First(&skill).Error; err == nil {
		if p := strings.TrimSpace(skill.Prompt); p != "" {
			return p
		}
	}
	return docSummarizerPrompt
}

// documentSummaryHash 指纹覆盖标题+正文：摘要 prompt 含标题，故标题变化也应触发重算（评审 P2）。
func documentSummaryHash(title, markdown string) string {
	return sha256Hex([]byte(strings.TrimSpace(title) + "\n\n" + strings.TrimSpace(markdown)))
}

// parseAttachments 解析 attachments JSONB 为按键保留的 raw map（保留未知键的原始字节）。
func parseAttachments(raw string) map[string]json.RawMessage {
	trimmed := strings.TrimSpace(raw)
	out := map[string]json.RawMessage{}
	if trimmed == "" || trimmed == "{}" {
		return out
	}
	if err := json.Unmarshal([]byte(trimmed), &out); err != nil {
		// attachments 不可解析时按空处理，绝不丢弃后续写入（生成会重建 summary 键）。
		return map[string]json.RawMessage{}
	}
	return out
}

// attachmentStringValue 读出某键的字符串值（非字符串/缺失返回空串）。
func attachmentStringValue(raw, key string) string {
	m := parseAttachments(raw)
	v, ok := m[key]
	if !ok {
		return ""
	}
	var str string
	if err := json.Unmarshal(v, &str); err != nil {
		return ""
	}
	return strings.TrimSpace(str)
}

// documentStoredSummary 返回已缓存的 AI 摘要（无则空串）。
func documentStoredSummary(doc models.Document) string {
	return attachmentStringValue(doc.Attachments, attachmentKeySummary)
}

// documentSummaryFresh 表示当前 markdown 已有匹配的 AI 摘要，无需重生成。
func documentSummaryFresh(doc models.Document) bool {
	if documentStoredSummary(doc) == "" {
		return false
	}
	return attachmentStringValue(doc.Attachments, attachmentKeySummaryHash) == documentSummaryHash(doc.Title, doc.Markdown)
}

// documentDisplaySummary 选源/卡片/列表的副标题：仅当 AI 摘要与当前正文/标题哈希一致（fresh）才用，
// 否则降级正文首段（评审 P1：避免展示生成期间正文已变的陈旧摘要；后续 GetDocument 懒触发会重生成自愈）。
func documentDisplaySummary(doc models.Document) string {
	if documentSummaryFresh(doc) {
		return documentStoredSummary(doc)
	}
	return documentCatalogueSummary(doc)
}

// maybeRefreshDocumentSummary 在已加载的 doc 上做同步快检，仅当需要时才起后台生成，
// 避免每次 Get/Update 都白白 spawn goroutine。可在保存成功后 / 预览时无害调用。
func (s *Service) maybeRefreshDocumentSummary(doc *models.Document) {
	if doc == nil || s == nil {
		return
	}
	if documentSummaryFresh(*doc) {
		return
	}
	s.refreshDocumentSummaryAsync(doc.ID)
}

// refreshDocumentSummaryAsync 后台生成并缓存文档 AI 摘要。
func (s *Service) refreshDocumentSummaryAsync(documentID uuid.UUID) {
	if s == nil || s.db == nil {
		return
	}
	// LLM 不可用直接不起 goroutine（降级态由 documentDisplaySummary 兜底）。
	if s.llm == nil || !s.llm.Available() {
		return
	}
	if _, loaded := summaryInflight.LoadOrStore(documentID, struct{}{}); loaded {
		return
	}

	go func() {
		defer summaryInflight.Delete(documentID)
		defer func() {
			if r := recover(); r != nil {
				log.Printf("doccreation summary generation panic: doc=%s recovered=%v", documentID, r)
			}
		}()

		ctx, cancel := context.WithTimeout(context.Background(), docSummaryLLMTimeout)
		defer cancel()

		// 用 commit 后的最新 doc 重新读取，重检门控（防与并发保存竞态）。
		var doc models.Document
		if err := s.db.First(&doc, "id = ?", documentID).Error; err != nil {
			log.Printf("doccreation summary reload failed: doc=%s err=%v", documentID, err)
			return
		}
		if documentSummaryFresh(doc) {
			return
		}
		body := strings.TrimSpace(doc.Markdown)
		if body == "" {
			return
		}

		userPrompt := "标题：" + emptyAsUnset(doc.Title) + "\n\n正文：\n" + truncateRunes(body, docSummaryMaxInputRunes)
		raw, _, err := s.completeRawLLMWithModel(ctx, s.resolveDocSummarizerPrompt(), userPrompt)
		if err != nil {
			log.Printf("doccreation summary llm failed: doc=%s err=%v", documentID, err)
			return
		}
		summary := truncateRunes(strings.TrimSpace(stripMarkdownFence(raw)), docSummaryMaxOutputRunes)
		if summary == "" {
			return
		}

		genHash := documentSummaryHash(doc.Title, doc.Markdown)
		if err := s.writeDocumentSummary(documentID, summary, genHash); err != nil {
			log.Printf("doccreation summary write failed: doc=%s err=%v", documentID, err)
		}
	}()
}

// writeDocumentSummary 把摘要原子合并进 attachments。
//   - 评审 P1：写回前重确认当前 title+正文哈希仍等于生成时 genHash，正文/标题已变则丢弃本次陈旧摘要
//     （后续触发会重生成），绝不落库滞后内容。
//   - 评审 P0：用 Postgres jsonb `||` 做 key-level 原子合并，避免与 RunExtraction 等并发写 attachments
//     的 read-modify-write 互相覆盖（见 ADR 0010）。只覆写 summary 两键，其余键由 DB 端保留。
func (s *Service) writeDocumentSummary(documentID uuid.UUID, summary, genHash string) error {
	var current models.Document
	if err := s.db.Select("id", "title", "markdown").First(&current, "id = ?", documentID).Error; err != nil {
		return err
	}
	if documentSummaryHash(current.Title, current.Markdown) != genHash {
		return nil // 正文/标题已变，丢弃陈旧摘要；下次 GetDocument/保存触发会重生成
	}
	patch, err := json.Marshal(map[string]string{
		attachmentKeySummary:     summary,
		attachmentKeySummaryHash: genHash,
	})
	if err != nil {
		return err
	}
	return s.db.Model(&models.Document{}).Where("id = ?", documentID).
		Update("attachments", gorm.Expr("COALESCE(attachments, '{}'::jsonb) || ?::jsonb", string(patch))).Error
}
