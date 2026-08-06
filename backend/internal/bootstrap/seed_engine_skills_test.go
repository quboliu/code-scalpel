package bootstrap

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// TestEngineSkills_Count 验证 seed 了预期数量（7 个）的引擎 skill。
func TestEngineSkills_Count(t *testing.T) {
	skills := engineSkills()
	const want = 7
	if len(skills) != want {
		t.Errorf("engineSkills() 应返回 %d 个 skill，实际 %d 个", want, len(skills))
	}
}

// TestEngineSkills_TargetTypeDraw 所有引擎 skill 的 target_type 必须是 "draw"。
func TestEngineSkills_TargetTypeDraw(t *testing.T) {
	for _, sk := range engineSkills() {
		if sk.TargetType != models.SkillTargetDraw {
			t.Errorf("slug=%q: target_type=%q, want %q", sk.Slug, sk.TargetType, models.SkillTargetDraw)
		}
	}
}

// TestEngineSkills_SlugAndConfigEngine 每个 skill 的 slug 必须匹配 draw-engine-<engine>，
// 且 Config.engine 字段值必须与 slug 后缀一致。
func TestEngineSkills_SlugAndConfigEngine(t *testing.T) {
	expected := []string{"mermaid", "plantuml", "graphviz", "d2", "markmap", "excalidraw", "drawio"}
	skills := engineSkills()
	for _, engine := range expected {
		wantSlug := "draw-engine-" + engine
		found := false
		for _, sk := range skills {
			if sk.Slug != wantSlug {
				continue
			}
			found = true
			// 验证 Config.engine 字段
			var cfg map[string]string
			if err := json.Unmarshal([]byte(sk.Config), &cfg); err != nil {
				t.Errorf("slug=%q: Config 不是合法 JSON: %v", sk.Slug, err)
				break
			}
			if cfg["engine"] != engine {
				t.Errorf("slug=%q: config.engine=%q, want %q", sk.Slug, cfg["engine"], engine)
			}
			break
		}
		if !found {
			t.Errorf("缺少 slug=%q 的引擎 skill", wantSlug)
		}
	}
}

// TestEngineSkills_NamespaceDraw 所有引擎 skill 的 namespace 必须是 "draw"。
func TestEngineSkills_NamespaceDraw(t *testing.T) {
	for _, sk := range engineSkills() {
		if sk.Namespace != models.SkillNamespaceDraw {
			t.Errorf("slug=%q: namespace=%q, want %q", sk.Slug, sk.Namespace, models.SkillNamespaceDraw)
		}
	}
}

// TestEngineSkills_VisibilitySystem 所有引擎 skill 必须是 system 可见性。
func TestEngineSkills_VisibilitySystem(t *testing.T) {
	for _, sk := range engineSkills() {
		if sk.Visibility != models.SkillVisibilityPublic {
			t.Errorf("slug=%q: visibility=%q, want %q", sk.Slug, sk.Visibility, models.SkillVisibilityPublic)
		}
	}
}

// TestEngineSkills_PromptNotEmpty 每个引擎 skill 的 prompt 必须非空且有实质内容。
func TestEngineSkills_PromptNotEmpty(t *testing.T) {
	for _, sk := range engineSkills() {
		if strings.TrimSpace(sk.Prompt) == "" {
			t.Errorf("slug=%q: prompt 为空", sk.Slug)
		}
		// 至少包含引擎名（大小写不敏感），证明是该引擎的专属内容
		engineName := strings.TrimPrefix(sk.Slug, "draw-engine-")
		if !strings.Contains(strings.ToLower(sk.Prompt), engineName) {
			t.Errorf("slug=%q: prompt 未包含引擎名 %q", sk.Slug, engineName)
		}
	}
}

// TestEngineSkills_ValidJSON 所有 jsonb 字段必须是合法 JSON。
func TestEngineSkills_ValidJSON(t *testing.T) {
	for _, sk := range engineSkills() {
		for _, field := range []struct {
			name  string
			value string
		}{
			{"Config", sk.Config},
			{"AllowedTools", sk.AllowedTools},
			{"Steps", sk.Steps},
		} {
			if !json.Valid([]byte(field.value)) {
				t.Errorf("slug=%q: 字段 %s=%q 不是合法 JSON", sk.Slug, field.name, field.value)
			}
		}
	}
}

// TestEngineSkills_MermaidPromptQuality Mermaid 引擎 skill 必须覆盖关键机械点：
// erDiagram、subgraph、linkStyle、classDef、sequenceDiagram。
func TestEngineSkills_MermaidPromptQuality(t *testing.T) {
	var mermaidPrompt string
	for _, sk := range engineSkills() {
		if sk.Slug == "draw-engine-mermaid" {
			mermaidPrompt = sk.Prompt
			break
		}
	}
	if mermaidPrompt == "" {
		t.Fatal("找不到 draw-engine-mermaid skill")
	}
	mustContain := []string{
		"erDiagram",
		"subgraph",
		"linkStyle",
		"classDef",
		"sequenceDiagram",
		"SQL DDL",
	}
	for _, kw := range mustContain {
		if !strings.Contains(mermaidPrompt, kw) {
			t.Errorf("draw-engine-mermaid prompt 缺失关键词 %q", kw)
		}
	}
}

// TestEngineSkills_GraphvizPromptQuality Graphviz prompt 必须覆盖：rankdir、cluster、penwidth、splines。
func TestEngineSkills_GraphvizPromptQuality(t *testing.T) {
	var prompt string
	for _, sk := range engineSkills() {
		if sk.Slug == "draw-engine-graphviz" {
			prompt = sk.Prompt
			break
		}
	}
	if prompt == "" {
		t.Fatal("找不到 draw-engine-graphviz skill")
	}
	for _, kw := range []string{"rankdir", "cluster", "penwidth", "splines", "ranksep"} {
		if !strings.Contains(prompt, kw) {
			t.Errorf("draw-engine-graphviz prompt 缺失关键词 %q", kw)
		}
	}
}

// TestEngineSkills_PromptNonEmpty 单源化后所有引擎 skill 的 Prompt 必须非空
// （防止 drawtools.EngineCheatsheet 引擎名拼错导致 seed 进空提示词）。
func TestEngineSkills_PromptNonEmpty(t *testing.T) {
	for _, sk := range engineSkills() {
		if strings.TrimSpace(sk.Prompt) == "" {
			t.Errorf("slug=%q: Prompt 为空——EngineCheatsheet 引擎名可能拼错", sk.Slug)
		}
		if len(sk.Prompt) < 500 {
			t.Errorf("slug=%q: Prompt 仅 %d 字节，疑似退化为弱版速查", sk.Slug, len(sk.Prompt))
		}
	}
}
