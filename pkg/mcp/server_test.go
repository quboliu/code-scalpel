package mcp

import (
	"strings"
	"testing"
)

func TestPlaybook_NonEmpty(t *testing.T) {
	p := Playbook()
	if p == "" {
		t.Fatal("playbook is empty (go:embed not working?)")
	}
	if len(p) < 100 {
		t.Errorf("playbook is suspiciously short: %d chars", len(p))
	}
}

func TestPlaybook_ContainsRequiredSections(t *testing.T) {
	p := Playbook()
	required := []string{
		"Tool selection by intent",
		"Common chains",
		"Anti-patterns",
	}
	for _, s := range required {
		if !strings.Contains(p, s) {
			t.Errorf("playbook missing required section: %q", s)
		}
	}
}

func TestPlaybook_ReferencesRealTools(t *testing.T) {
	p := Playbook()
	// 必须引用 pkg/mcp/server.go 真实注册的 tool 名
	tools := []string{
		"list_packages",
		"list_package_contents",
		"get_entity_detail",
		"search_entities",
		"get_callers",
		"get_callees",
		"get_call_path",
		"get_implementations",
		"get_interfaces_of",
		"analyze_impact",
		"detect_circular_deps",
		"get_field_access",
		"detect_write_conflicts",
		"get_goroutine_launches",
		"get_complexity_report",
		"detect_dead_code",
		"get_coupling_report",
		"execute_cypher",
	}
	for _, name := range tools {
		if !strings.Contains(p, name) {
			t.Errorf("playbook missing reference to tool: %s", name)
		}
	}
}

func TestPlaybook_MentionsCardinalAntiPatterns(t *testing.T) {
	p := Playbook()
	// Anti-patterns 必含 v1.1 P0.3 graph-first 引导的核心点
	mustHave := []string{
		"grep 源码",     // §3.1
		"provenance",   // §3.5 (P0.1 输出)
	}
	for _, s := range mustHave {
		if !strings.Contains(p, s) {
			t.Errorf("playbook missing anti-pattern keyword: %q", s)
		}
	}
}
