package drawchat

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"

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

	composerRefs := toComposerReferences(refs)
	result := composerctx.NewResolver(s.db).Resolve(userID, composerRefs, nil)
	for _, drop := range result.DroppedReferences {
		slog.Warn("drawchat: drop reference",
			"kind", drop.Kind, "id", drop.ID, "label", drop.Label,
			"user_id", userID, "reason", drop.Reason)
	}
	projection := composerctx.ProjectReferenceContext(result, composerRefs)
	emitProjectedReferenceEvents(out, refs, projection.Inputs)
	return projection.Text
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

func emitProjectedReferenceEvents(out chan<- ChatEvent, refs []Reference, inputs []composerctx.ProjectedInputReference) {
	for _, input := range inputs {
		if input.Index >= 0 && input.Index < len(refs) {
			emitResolveReferenceEvent(out, input.Index, refs[input.Index])
		}
	}
}

// resolveComposerCommand consumes the command result from Composer Context
// Resolution so Draw does not duplicate skill visibility lookup rules.
func (s *Service) resolveComposerCommand(userID uuid.UUID, command *CommandInvocation) *composerctx.CommandResult {
	if s.db == nil || command == nil || strings.TrimSpace(command.SkillSlug) == "" {
		return nil
	}
	result := composerctx.NewResolver(s.db).Resolve(userID, nil, toComposerCommand(command))
	if result.Command == nil {
		slog.Warn("drawchat: command skill not found or not visible",
			"slug", command.SkillSlug, "user_id", userID)
		return nil
	}
	return result.Command
}

func toComposerCommand(command *CommandInvocation) *composerctx.CommandInvocation {
	if command == nil {
		return nil
	}
	return &composerctx.CommandInvocation{
		SkillSlug: command.SkillSlug,
		Builtin:   command.Builtin,
	}
}
