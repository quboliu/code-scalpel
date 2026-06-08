package agent

import (
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

// Reference 是一条结构化 @ 引用（03 §A.2 冻结契约，JSON 键与 drawchat.Reference 一致）。
type Reference = composerctx.Reference

// CommandInvocation 是 / 命令的结构化负载（03 §A.2 冻结契约，键与 drawchat 一致）。
type CommandInvocation = composerctx.CommandInvocation

// Reference kind 枚举（03 §A.1，前后端必须一致）。pkg/agent 仅保留别名，
// 解析语义由 Composer Context Resolution Module 拥有。
const (
	refKindCodeset         = composerctx.RefKindCodeset
	refKindDiagramSet      = composerctx.RefKindDiagramSet
	refKindDocument        = composerctx.RefKindDocument
	refKindWritingParadigm = composerctx.RefKindWritingParadigm
	refKindDiagramParadigm = composerctx.RefKindDiagramParadigm
	refKindSymbol          = composerctx.RefKindSymbol
	refKindFile            = composerctx.RefKindFile
)

// resolveReferenceContext 是 Cody / code-agent 的 Adapter 辅助函数：共享 Module
// 负责解析，pkg/agent 只把结构化结果渲染成旧 query 注入文本。
func resolveReferenceContext(db *gorm.DB, userID uuid.UUID, refs []Reference) string {
	if db == nil || len(refs) == 0 {
		return ""
	}
	result := composerctx.NewResolver(db).Resolve(userID, refs, nil)
	logDroppedComposerReferences(userID, result.DroppedReferences)
	return composerctx.RenderReferenceContext(result, refs)
}

// composeAskQuery 把 @ 引用注入上下文 + / 命令 skill prompt 拌进本轮 user query
// （arm-the-turn）。无注入则原样返回 query。注入块用清晰分隔标注，便于 LLM 区分
// 「附加上下文」与「用户问题」。
func composeAskQuery(db *gorm.DB, userID uuid.UUID, query string, refs []Reference, command *CommandInvocation) string {
	if db == nil || (len(refs) == 0 && !hasSkillCommand(command)) {
		return query
	}

	result := composerctx.NewResolver(db).Resolve(userID, refs, command)
	logDroppedComposerReferences(userID, result.DroppedReferences)

	var blocks []string

	if result.Command != nil {
		blocks = append(blocks, "【本轮命令指引（/"+result.Command.SkillSlug+"）】\n"+result.Command.Prompt)
	}

	if refCtx := composerctx.RenderReferenceContext(result, refs); refCtx != "" {
		blocks = append(blocks, "【本轮引用的资源（@）】\n"+refCtx)
	}

	if len(blocks) == 0 {
		return query
	}
	blocks = append(blocks, "【用户问题】\n"+query)
	return strings.Join(blocks, "\n\n")
}

func hasSkillCommand(command *CommandInvocation) bool {
	return command != nil && strings.TrimSpace(command.SkillSlug) != ""
}

func logDroppedComposerReferences(userID uuid.UUID, drops []composerctx.DroppedReference) {
	for _, drop := range drops {
		slog.Warn("agent: drop composer reference",
			"kind", drop.Kind, "id", drop.ID, "label", drop.Label,
			"user_id", userID, "reason", drop.Reason)
	}
}
