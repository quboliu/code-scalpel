package tools

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// SkillProvider is the narrow read surface over the skills table that the
// progressive-disclosure tools (list_skills / use_skill) depend on. It is
// satisfied by *agent.SessionStore in production and by a fake in tests, so
// these tools can be exercised at their real shape without a database.
//
// 进度式披露（progressive disclosure，ADR 0016 §九 Q7）：模型在循环中途自调
// list_skills 看可用 skill 清单、再 use_skill 把某 skill 的 playbook（prompt +
// steps）拉进上下文，自我导引后续步骤——而不止在回合开始前置选死。
type SkillProvider interface {
	// ListSkillsFiltered returns active skills matching the filter (target_type,
	// engine, owner-visibility scope).
	ListSkillsFiltered(f agent.SkillFilter) ([]models.Skill, error)
	// GetSkillBySlug loads a single active skill by slug.
	GetSkillBySlug(slug string) (*models.Skill, error)
}

// --- ListSkillsTool ---

// ListSkillsTool lets the model discover which skills it may pull in via
// use_skill. It reuses ListSkillsFiltered so the same target_type / owner
// visibility rules as the `/` command surface apply. Owner-scoped skills are
// only listed when a trusted actor is present in the context (fail-closed:
// no actor => system skills only, never private ones leaked).
type ListSkillsTool struct {
	Skills SkillProvider
}

func (t *ListSkillsTool) Name() string { return "list_skills" }
func (t *ListSkillsTool) Description() string {
	return "列出当前可按需调用（use_skill）的 skill（playbook）清单。用于在循环中途发现可用的方法论：" +
		"先调本工具看 slug/name/description，再用 use_skill 把选定 skill 的 playbook 拉进上下文。" +
		"可选按 target_type（codeset/document/draw）或 category 过滤。"
}
func (t *ListSkillsTool) IsReadOnly() bool             { return true }
func (t *ListSkillsTool) IsConcurrencySafe() bool      { return true }
func (t *ListSkillsTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *ListSkillsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "target_type", Type: "string", Required: false, Description: "按目标类型过滤：codeset / document / draw（留空返回全部）", Enum: []string{"codeset", "document", "draw"}},
		{Name: "category", Type: "string", Required: false, Description: "按类别过滤：analysis / generation / exploration / custom（留空返回全部）"},
	}
}

func (t *ListSkillsTool) Validate(_ map[string]any) error { return nil }

func (t *ListSkillsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Skills == nil {
		return nil, fmt.Errorf("list_skills: skill provider not configured")
	}

	// Owner-visibility scope from the trusted actor context (never LLM args).
	// fail-closed: uuid.Nil actor => system skills only.
	actor, _ := agent.ActorUserIDFromContext(ctx)

	filter := agent.SkillFilter{
		TargetType: strings.TrimSpace(getString(args, "target_type")),
		UserID:     actor,
	}
	skills, err := t.Skills.ListSkillsFiltered(filter)
	if err != nil {
		return nil, fmt.Errorf("list_skills: %w", err)
	}

	categoryFilter := strings.TrimSpace(getString(args, "category"))

	type skillSummary struct {
		Slug          string `json:"slug"`
		Name          string `json:"name"`
		Description   string `json:"description,omitempty"`
		TargetType    string `json:"target_type"`
		Category      string `json:"category"`
		ExecutionMode string `json:"execution_mode"`
	}
	out := make([]skillSummary, 0, len(skills))
	for i := range skills {
		s := &skills[i]
		if categoryFilter != "" && s.Category != categoryFilter {
			continue
		}
		out = append(out, skillSummary{
			Slug:          s.Slug,
			Name:          s.Name,
			Description:   s.Description,
			TargetType:    s.TargetType,
			Category:      s.Category,
			ExecutionMode: s.ExecutionMode,
		})
	}

	if len(out) == 0 {
		return map[string]any{"skills": []any{}, "count": 0, "message": "没有匹配的可用 skill"}, nil
	}
	return map[string]any{"skills": out, "count": len(out)}, nil
}

// --- UseSkillTool ---

// UseSkillTool is the progressive-disclosure entry point: given a slug, it
// loads the skill and returns its playbook (prompt + key steps + allowed_tools
// hint) as a tool_result. The instructions enter the conversation and the model
// self-directs the subsequent steps — this is "选用某 skill" turned into a tool
// the model can call mid-loop, the natural extension of "能力即 tool".
//
// 安全边界（ADR 0016 §九 Q7 follow-up）：本工具只允许把当前 live tool 集按
// skill.allowed_tools 做交集收窄，绝不把回合起始白名单之外的工具加回来。
type UseSkillTool struct {
	Skills SkillProvider
}

func (t *UseSkillTool) Name() string { return "use_skill" }
func (t *UseSkillTool) Description() string {
	return "按 slug 拉取某个 skill（playbook）的方法论指令到当前上下文，用于在循环中途自主采用一套打包好的" +
		"分析/生成范式（progressive disclosure）。返回该 skill 的 prompt（角色与方法论）+ 关键 steps 描述 +" +
		"建议使用的工具集，你据此自我规划后续步骤。不确定有哪些 skill 时，先调 list_skills 查看可用清单。"
}
func (t *UseSkillTool) IsReadOnly() bool             { return true }
func (t *UseSkillTool) IsConcurrencySafe() bool      { return false }
func (t *UseSkillTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *UseSkillTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "slug", Type: "string", Required: true, Description: "要拉取 playbook 的 skill slug（可先用 list_skills 查询）"},
	}
}

func (t *UseSkillTool) Validate(args map[string]any) error {
	return requireString(args, "slug")
}

func (t *UseSkillTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Skills == nil {
		return nil, fmt.Errorf("use_skill: skill provider not configured")
	}
	slug := strings.TrimSpace(getString(args, "slug"))
	if slug == "" {
		return nil, fmt.Errorf("use_skill: slug is required")
	}

	skill, err := t.Skills.GetSkillBySlug(slug)
	if err != nil {
		return nil, fmt.Errorf("use_skill: skill not found: %s", slug)
	}

	// fail-closed visibility: private skills are only disclosed to their owner.
	// system / public skills are open. No actor => private skills are hidden so
	// the LLM cannot harvest another user's private playbook by guessing slugs.
	actor, ok := agent.ActorUserIDFromContext(ctx)
	if !ok {
		actor = uuid.Nil
	}
	if !assets.CanRead(actor, skill.OwnerID, skill.Visibility == models.SkillVisibilityPublic) {
		return nil, fmt.Errorf("use_skill: skill not found: %s", slug)
	}

	allowed := agent.ParseAllowedTools(skill)
	agent.ApplyUseSkillToolScope(ctx, skill.Slug, allowed)

	return map[string]any{
		"slug":           skill.Slug,
		"name":           skill.Name,
		"target_type":    skill.TargetType,
		"execution_mode": skill.ExecutionMode,
		"playbook":       renderSkillPlaybook(skill),
	}, nil
}

// renderSkillPlaybook turns a Skill into a human/LLM-readable playbook string:
// the role/methodology prompt, the ordered steps (if any) and the suggested
// tool set. This is the payload that enters the conversation so the model can
// self-direct.
func renderSkillPlaybook(skill *models.Skill) string {
	var b strings.Builder

	fmt.Fprintf(&b, "# Skill 「%s」playbook\n\n", skill.Name)
	if skill.Description != "" {
		fmt.Fprintf(&b, "%s\n\n", skill.Description)
	}

	if p := strings.TrimSpace(skill.Prompt); p != "" {
		b.WriteString("## 角色与方法论\n\n")
		b.WriteString(p)
		b.WriteString("\n\n")
	}

	if steps, err := agent.SkillToStrategy(skill); err == nil && len(steps.Steps) > 0 {
		b.WriteString("## 建议步骤（可按中间结果增删/重排，非机械固定）\n\n")
		for i, s := range steps.Steps {
			fmt.Fprintf(&b, "%d. ", i+1)
			if s.ToolName != "" {
				fmt.Fprintf(&b, "调用 `%s`", s.ToolName)
				if s.Description != "" {
					b.WriteString("：")
				}
			}
			if s.Description != "" {
				b.WriteString(s.Description)
			}
			b.WriteString("\n")
		}
		b.WriteString("\n")
	}

	allowed := agent.ParseAllowedTools(skill)
	if len(allowed) == 1 && allowed[0] == "*" {
		b.WriteString("## 建议工具集\n\n该 skill 不限定工具，可使用当前可见的全部工具。\n")
	} else if len(allowed) > 0 {
		fmt.Fprintf(&b, "## 建议工具集\n\n围绕这套方法论，优先使用：%s。\n", strings.Join(allowed, ", "))
	}

	b.WriteString("\n（注：拉取本 skill 后，本会话后续实际可调用工具会按该 skill 的 allowed_tools 与当前可见工具取交集；`[\"*\"]` 不收窄，且不会扩出本回合起始工具白名单。）\n")

	return b.String()
}

// compile-time assertion that *agent.SessionStore satisfies SkillProvider, so
// the router.go wiring (PlatformDeps.Skills = sessionStore) stays type-safe.
var _ SkillProvider = (*agent.SessionStore)(nil)
