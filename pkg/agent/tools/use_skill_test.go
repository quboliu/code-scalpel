package tools

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// skillSlugsFromResult extracts the set of slugs from a list_skills result map,
// going through JSON so it does not depend on the unexported element type.
func skillSlugsFromResult(t *testing.T, m map[string]any) map[string]bool {
	t.Helper()
	raw, err := json.Marshal(m["skills"])
	if err != nil {
		t.Fatalf("marshal skills: %v", err)
	}
	var items []struct {
		Slug string `json:"slug"`
	}
	if err := json.Unmarshal(raw, &items); err != nil {
		t.Fatalf("unmarshal skills: %v", err)
	}
	out := make(map[string]bool, len(items))
	for _, it := range items {
		out[it.Slug] = true
	}
	return out
}

// fakeSkillProvider is an in-memory SkillProvider for real-shape tool tests.
// It mirrors SessionStore.ListSkillsFiltered's owner-visibility scope (system
// OR owner_id=UserID) and GetSkillBySlug's active lookup, without a database.
type fakeSkillProvider struct {
	skills []models.Skill
}

func (f *fakeSkillProvider) ListSkillsFiltered(flt agent.SkillFilter) ([]models.Skill, error) {
	var out []models.Skill
	for _, s := range f.skills {
		if s.Status != models.SkillStatusActive {
			continue
		}
		if flt.TargetType != "" && s.TargetType != flt.TargetType {
			continue
		}
		// scope: when a non-nil actor is given, return system + own private.
		if flt.UserID != uuid.Nil {
			if s.Visibility != models.SkillVisibilityPublic &&
				(s.OwnerID == nil || *s.OwnerID != flt.UserID) {
				continue
			}
		} else {
			// no actor => system only (fail-closed).
			if s.Visibility != models.SkillVisibilityPublic {
				continue
			}
		}
		out = append(out, s)
	}
	return out, nil
}

func (f *fakeSkillProvider) GetSkillBySlug(slug string) (*models.Skill, error) {
	for i := range f.skills {
		if f.skills[i].Slug == slug && f.skills[i].Status == models.SkillStatusActive {
			s := f.skills[i]
			return &s, nil
		}
	}
	return nil, errNotFound
}

type fakeErr string

func (e fakeErr) Error() string { return string(e) }

const errNotFound = fakeErr("not found")

func ownerID(id uuid.UUID) *uuid.UUID { return &id }

func sampleSkills(owner uuid.UUID) []models.Skill {
	return []models.Skill{
		{
			Slug: "architecture-review", Name: "架构评审", Description: "评审系统架构",
			TargetType: models.SkillTargetCodeset, Category: models.SkillCategoryAnalysis,
			ExecutionMode: models.SkillModeFreeform, Visibility: models.SkillVisibilityPublic,
			Status:       models.SkillStatusActive,
			Prompt:       "你是资深架构师，自主规划分析。",
			Steps:        `[{"tool_name":"list_packages","description":"获取全局视图"},{"tool_name":"detect_circular_deps","description":"找循环依赖"}]`,
			AllowedTools: `["list_packages","detect_circular_deps"]`,
		},
		{
			Slug: "my-private-skill", Name: "我的私有技能", Description: "私有",
			TargetType: models.SkillTargetCodeset, Category: models.SkillCategoryCustom,
			ExecutionMode: models.SkillModeFreeform, Visibility: models.SkillVisibilityPrivate,
			OwnerID: ownerID(owner), Status: models.SkillStatusActive,
			Prompt: "私有方法论", AllowedTools: `["*"]`,
		},
		{
			Slug: "other-private", Name: "他人私有", Description: "别人的",
			TargetType: models.SkillTargetDocument, Category: models.SkillCategoryCustom,
			ExecutionMode: models.SkillModeFreeform, Visibility: models.SkillVisibilityPrivate,
			OwnerID: ownerID(uuid.New()), Status: models.SkillStatusActive,
			Prompt: "别人的方法论", AllowedTools: `["*"]`,
		},
	}
}

func TestListSkillsTool_OwnerScope(t *testing.T) {
	actor := uuid.New()
	tool := &ListSkillsTool{Skills: &fakeSkillProvider{skills: sampleSkills(actor)}}

	// With a trusted actor: system + own private visible, other's private hidden.
	ctx := agent.WithActorUserID(context.Background(), actor)
	res, err := tool.Execute(ctx, map[string]any{})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	m := res.(map[string]any)
	if m["count"].(int) != 2 {
		t.Fatalf("expected 2 skills (system + own private), got %v", m["count"])
	}
	slugs := skillSlugsFromResult(t, m)
	if !slugs["architecture-review"] || !slugs["my-private-skill"] {
		t.Fatalf("expected system + own private slugs, got %v", slugs)
	}
	if slugs["other-private"] {
		t.Fatalf("other user's private skill leaked")
	}
}

func TestListSkillsTool_NoActorSystemOnly(t *testing.T) {
	tool := &ListSkillsTool{Skills: &fakeSkillProvider{skills: sampleSkills(uuid.New())}}
	// No actor in ctx => fail-closed to system skills only.
	res, err := tool.Execute(context.Background(), map[string]any{})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	m := res.(map[string]any)
	if m["count"].(int) != 1 {
		t.Fatalf("expected 1 system skill with no actor, got %v", m["count"])
	}
}

func TestListSkillsTool_TargetTypeFilter(t *testing.T) {
	actor := uuid.New()
	tool := &ListSkillsTool{Skills: &fakeSkillProvider{skills: sampleSkills(actor)}}
	ctx := agent.WithActorUserID(context.Background(), actor)
	res, err := tool.Execute(ctx, map[string]any{"target_type": "document"})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	m := res.(map[string]any)
	// other-private is document but owned by someone else => filtered out by scope.
	if m["count"].(int) != 0 {
		t.Fatalf("expected 0 document skills visible to this actor, got %v", m["count"])
	}
}

func TestUseSkillTool_RendersPlaybook(t *testing.T) {
	tool := &UseSkillTool{Skills: &fakeSkillProvider{skills: sampleSkills(uuid.New())}}
	res, err := tool.Execute(context.Background(), map[string]any{"slug": "architecture-review"})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	m := res.(map[string]any)
	if m["slug"] != "architecture-review" {
		t.Fatalf("slug mismatch: %v", m["slug"])
	}
	pb, _ := m["playbook"].(string)
	for _, want := range []string{"架构评审", "你是资深架构师", "list_packages", "detect_circular_deps", "建议工具集"} {
		if !strings.Contains(pb, want) {
			t.Fatalf("playbook missing %q; got:\n%s", want, pb)
		}
	}
}

func TestUseSkillTool_PrivateFailClosed(t *testing.T) {
	actor := uuid.New()
	tool := &UseSkillTool{Skills: &fakeSkillProvider{skills: sampleSkills(actor)}}

	// No actor: another user's private skill must not disclose its playbook.
	if _, err := tool.Execute(context.Background(), map[string]any{"slug": "other-private"}); err == nil {
		t.Fatal("expected error pulling other user's private skill with no actor")
	}

	// Wrong actor: still hidden.
	ctx := agent.WithActorUserID(context.Background(), actor)
	if _, err := tool.Execute(ctx, map[string]any{"slug": "other-private"}); err == nil {
		t.Fatal("expected error pulling other user's private skill as non-owner")
	}

	// Own private: allowed.
	if _, err := tool.Execute(ctx, map[string]any{"slug": "my-private-skill"}); err != nil {
		t.Fatalf("owner should be able to pull own private skill: %v", err)
	}
}

func TestUseSkillTool_Validate(t *testing.T) {
	tool := &UseSkillTool{Skills: &fakeSkillProvider{}}
	if err := tool.Validate(map[string]any{}); err == nil {
		t.Fatal("expected validation error for missing slug")
	}
	if err := tool.Validate(map[string]any{"slug": "x"}); err != nil {
		t.Fatalf("unexpected validation error: %v", err)
	}
}

func TestSkillTools_RegisterAndShape(t *testing.T) {
	r := agent.NewToolRegistry()
	RegisterPlatformTools(r, &PlatformDeps{Skills: &fakeSkillProvider{}})

	for _, name := range []string{"list_skills", "use_skill"} {
		tl, ok := r.Get(name)
		if !ok {
			t.Fatalf("%s not registered", name)
		}
		if tl.Description() == "" {
			t.Errorf("%s has empty description", name)
		}
		if tl.Category() != agent.ToolCategoryPlatform {
			t.Errorf("%s category = %s, want platform", name, tl.Category())
		}
		if !tl.IsReadOnly() {
			t.Errorf("%s should be read-only", name)
		}
		// definition must produce a valid object schema
		def := agent.ToolToDefinition(tl)
		if def.InputSchema["type"] != "object" {
			t.Errorf("%s schema type = %v, want object", name, def.InputSchema["type"])
		}
	}

	// use_skill requires slug
	useDef := func() agent.ToolDefinition {
		tl, _ := r.Get("use_skill")
		return agent.ToolToDefinition(tl)
	}()
	req, _ := useDef.InputSchema["required"].([]string)
	if len(req) != 1 || req[0] != "slug" {
		t.Errorf("use_skill required = %v, want [slug]", req)
	}
}

func TestSkillTools_SkippedWhenNoProvider(t *testing.T) {
	r := agent.NewToolRegistry()
	// DB nil + Skills nil: skill tools must not be registered (no panic).
	RegisterPlatformTools(r, &PlatformDeps{})
	if _, ok := r.Get("use_skill"); ok {
		t.Error("use_skill should be skipped when Skills provider is nil")
	}
	if _, ok := r.Get("list_skills"); ok {
		t.Error("list_skills should be skipped when Skills provider is nil")
	}
}
