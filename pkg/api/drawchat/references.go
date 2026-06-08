package drawchat

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

// resolveReferences 把本轮结构化 @ 引用按 kind 分类水合为一段注入上下文文本，
// 并对每条引用发一个 agent.tool_use 事件让 inspector 看到 agent 实际拿到了什么。
//
// Composer Context Resolution Module 拥有 kind/id 解释、可见性、版本和预算；
// Draw Adapter 只负责 prompt 文本形态与 inspector event。
func (s *Service) resolveReferences(ctx context.Context, userID uuid.UUID, refs []Reference, out chan<- ChatEvent) string {
	_ = ctx
	if s.db == nil || len(refs) == 0 {
		return ""
	}

	result := composerctx.NewResolver(s.db).Resolve(userID, toComposerReferences(refs), nil)
	for _, drop := range result.DroppedReferences {
		slog.Warn("drawchat: drop reference",
			"kind", drop.Kind, "id", drop.ID, "label", drop.Label,
			"user_id", userID, "reason", drop.Reason)
	}
	return renderDrawReferenceContext(result, refs, out)
}

type drawReferenceRenderKey struct {
	kind string
	id   string
}

func renderDrawReferenceContext(result composerctx.Result, refs []Reference, out chan<- ChatEvent) string {
	var b strings.Builder
	handles := groupDrawHandlesByReference(result.Handles)
	blocks := groupDrawBlocksByReference(result.InlineBlocks)

	for i, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			continue
		}
		key := drawReferenceRenderKey{kind: kind, id: id}
		if queue := handles[key]; len(queue) > 0 {
			emitResolveReferenceEvent(out, i, ref)
			appendDrawHandleReference(&b, queue[0])
			handles[key] = queue[1:]
			continue
		}
		if queue := blocks[key]; len(queue) > 0 {
			emitResolveReferenceEvent(out, i, ref)
			appendDrawInlineBlock(&b, queue[0])
			blocks[key] = queue[1:]
		}
	}

	for _, handle := range result.Handles {
		if handle.InputID == "" {
			appendDrawHandleReference(&b, handle)
		}
	}
	for _, block := range result.InlineBlocks {
		if block.InputID == "" {
			appendDrawInlineBlock(&b, block)
		}
	}

	return strings.TrimSpace(b.String())
}

func toComposerReferences(refs []Reference) []composerctx.Reference {
	out := make([]composerctx.Reference, 0, len(refs))
	for _, ref := range refs {
		out = append(out, composerctx.Reference{
			Kind:  ref.Kind,
			ID:    ref.ID,
			Label: ref.Label,
		})
	}
	return out
}

func groupDrawHandlesByReference(handles []composerctx.HandleReference) map[drawReferenceRenderKey][]composerctx.HandleReference {
	out := make(map[drawReferenceRenderKey][]composerctx.HandleReference, len(handles))
	for _, handle := range handles {
		key := drawReferenceRenderKey{kind: handle.Kind, id: firstNonEmptyDraw(handle.InputID, handle.ID)}
		out[key] = append(out[key], handle)
	}
	return out
}

func groupDrawBlocksByReference(blocks []composerctx.InlineBlock) map[drawReferenceRenderKey][]composerctx.InlineBlock {
	out := make(map[drawReferenceRenderKey][]composerctx.InlineBlock, len(blocks))
	for _, block := range blocks {
		key := drawReferenceRenderKey{kind: block.Kind, id: firstNonEmptyDraw(block.InputID, block.ID)}
		out[key] = append(out[key], block)
	}
	return out
}

func firstNonEmptyDraw(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func emitResolveReferenceEvent(out chan<- ChatEvent, index int, ref Reference) {
	if out == nil {
		return
	}
	out <- ChatEvent{Type: "agent.tool_use", Data: map[string]any{
		"id":   fmt.Sprintf("ref-%d", index),
		"name": "resolve_reference",
		"args": map[string]string{"kind": ref.Kind, "id": ref.ID, "label": ref.Label},
	}}
}

func appendDrawHandleReference(b *strings.Builder, handle composerctx.HandleReference) {
	if handle.Name == "project_id" {
		fmt.Fprintf(b, "- [%s] %s（project_id=%s）—— 大资源，未 inline；"+
			"如需其代码内容请用 codeset 检索工具按需查询。\n", handle.Kind, handle.Title, handle.Value)
		return
	}
	fmt.Fprintf(b, "- [%s] %s（%s=%s）—— 大资源，未 inline。\n", handle.Kind, handle.Title, handle.Name, handle.Value)
}

func appendDrawInlineBlock(b *strings.Builder, block composerctx.InlineBlock) {
	if block.Omitted {
		fmt.Fprintf(b, "- [%s] %s —— （已达本轮引用注入总额上限，正文省略）\n", block.Kind, block.Title)
		return
	}
	body := strings.TrimSpace(block.Body)
	if body == "" {
		fmt.Fprintf(b, "- [%s] %s —— （正文为空）\n", block.Kind, block.Title)
		return
	}
	fmt.Fprintf(b, "\n## [%s] %s\n", block.Kind, block.Title)
	b.WriteString(body)
	if block.Truncated {
		b.WriteString("\n…（正文超长，已截断）")
	}
	b.WriteString("\n")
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
