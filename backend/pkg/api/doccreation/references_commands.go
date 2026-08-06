package doccreation

import (
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

// CommandInvocation 是 / 命令的结构化负载（arm-the-turn）。SkillSlug 指向 skills
// 表中的领域命令，后端把其 prompt 拌进本轮 goal（freeform 引擎只认 goal）。
// Builtin 一般前端自处理（/clear 等），后端留扩展。
type CommandInvocation struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

type resolvedDocCommand struct {
	SkillSlug string
	Prompt    string
}

func hasDocSkillCommand(command *CommandInvocation) bool {
	return command != nil && strings.TrimSpace(command.SkillSlug) != ""
}

func toComposerCommandInvocation(command *CommandInvocation) *composerctx.CommandInvocation {
	if command == nil {
		return nil
	}
	return &composerctx.CommandInvocation{
		SkillSlug: command.SkillSlug,
		Builtin:   command.Builtin,
	}
}

func toResolvedDocCommand(command *composerctx.CommandResult) *resolvedDocCommand {
	if command == nil {
		return nil
	}
	return &resolvedDocCommand{
		SkillSlug: command.SkillSlug,
		Prompt:    command.Prompt,
	}
}

// buildGoalWithCommandPrompt 把领域命令 skill 的 prompt 以「命令指令」段拌进 goal。
// freeform 引擎只把 input["goal"] 喂 LLM，故命令 prompt 必须经 goal 注入（arm-the-turn）。
// prompt 为空时原样返回 goal。
func buildGoalWithCommandPrompt(goal, prompt string) string {
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		return goal
	}
	return "【命令指令】请按以下命令配方执行本轮创作（这是“怎么做”的指导，禁止把本指导文字本身写进文档正文）：\n" +
		prompt +
		"\n——————\n【创作目标】" + goal
}
