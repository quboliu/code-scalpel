package paradigm

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestNormalizeV0ProjectsMarkdownOutline(t *testing.T) {
	body := strings.Join([]string{
		"# Intro",
		"",
		"body",
		"```md",
		"# Not a heading",
		"```",
		"## Details",
		"### Close ###",
	}, "\n")

	doc, err := Normalize(SchemaVersionLegacyMarkdown, "", body)
	if err != nil {
		t.Fatalf("Normalize v0: %v", err)
	}
	if doc.Outline == nil {
		t.Fatal("expected outline")
	}
	if !doc.Outline.Enabled {
		t.Fatal("expected outline to be enabled when headings exist")
	}
	if got, want := len(doc.Outline.Sections), 3; got != want {
		t.Fatalf("sections len = %d, want %d", got, want)
	}
	want := []OutlineSection{
		{Level: 1, Title: "Intro", Required: true},
		{Level: 2, Title: "Details", Required: true},
		{Level: 3, Title: "Close", Required: true},
	}
	for i := range want {
		if doc.Outline.Sections[i].Level != want[i].Level ||
			doc.Outline.Sections[i].Title != want[i].Title ||
			doc.Outline.Sections[i].Required != want[i].Required {
			t.Fatalf("section[%d] = %+v, want %+v", i, doc.Outline.Sections[i], want[i])
		}
	}
	if got, want := doc.AgentMeta.MetaVersion, 1; got != want {
		t.Fatalf("agent_meta.meta_version = %d, want %d", got, want)
	}
	assertStringSlicesEqual(t, doc.AgentMeta.Priority, DefaultPriority())
}

func TestNormalizeV1CompleteJSON(t *testing.T) {
	raw := `{
		"guidance":"Write with a concrete point of view.",
		"structure_paradigm":{
			"summary":"Lead with context, then decision.",
			"progression":["context","decision","implications"],
			"section_roles":[{"title":"Decision","purpose":"state the choice","must_include":["chosen path"],"avoid":["ambiguous wording"]}]
		},
		"format_rules":{
			"summary":"Concise technical prose.",
			"tone":["direct"],
			"heading_style":"short",
			"paragraph_style":"compact",
			"lists_tables":"use tables for comparisons",
			"must":["field paths"],
			"avoid":["marketing copy"]
		},
		"reasoning_pattern":{
			"summary":"Claim, evidence, tradeoff.",
			"claim_flow":["claim","evidence","tradeoff"],
			"evidence_policy":["cite source data"],
			"tradeoff_style":"explicit",
			"counterargument_handling":"name rejected alternatives"
		},
		"outline":{"enabled":true,"sections":[{"level":2,"title":"Decision","purpose":"state outcome","required":true}]},
		"agent_meta":{
			"meta_version":1,
			"summary":"ADR-style decision writing.",
			"applicability":{"use_when":["architecture decision"],"avoid_when":["personal note"]},
			"priority":["reasoning_pattern","structure_paradigm","format_rules","outline"],
			"constraints":{"must":["state decision"],"should":["compare options"],"avoid":["burying the conclusion"]},
			"style_profile":{"tone":["direct"],"format":["adr"],"evidence":["source-linked"]},
			"moves":[{"id":"state-decision","goal":"make outcome clear","inputs":["context"],"outputs":["decision"]}],
			"review_checklist":["decision is explicit"]
		}
	}`

	doc, err := Normalize(SchemaVersionParadigmDoc, raw, "")
	if err != nil {
		t.Fatalf("Normalize v1: %v", err)
	}
	if got, want := doc.Guidance, "Write with a concrete point of view."; got != want {
		t.Fatalf("guidance = %q, want %q", got, want)
	}
	if got, want := doc.StructureParadigm.SectionRoles[0].MustInclude[0], "chosen path"; got != want {
		t.Fatalf("must_include[0] = %q, want %q", got, want)
	}
	if got, want := doc.AgentMeta.Moves[0].ID, "state-decision"; got != want {
		t.Fatalf("move id = %q, want %q", got, want)
	}
	if got, want := doc.AgentMeta.ReviewChecklist[0], "decision is explicit"; got != want {
		t.Fatalf("review_checklist[0] = %q, want %q", got, want)
	}
}

func TestNormalizeV1MissingFieldsGetDefaults(t *testing.T) {
	doc, err := Normalize(SchemaVersionParadigmDoc, `{"guidance":"minimal"}`, "")
	if err != nil {
		t.Fatalf("Normalize v1 minimal: %v", err)
	}
	if doc.Outline == nil {
		t.Fatal("expected default outline")
	}
	if doc.Outline.Enabled {
		t.Fatal("default outline should be disabled")
	}
	assertNonNilStringSlice(t, "structure_paradigm.progression", doc.StructureParadigm.Progression)
	assertNonNilStringSlice(t, "format_rules.tone", doc.FormatRules.Tone)
	assertNonNilStringSlice(t, "reasoning_pattern.claim_flow", doc.ReasoningPattern.ClaimFlow)
	assertNonNilStringSlice(t, "agent_meta.applicability.use_when", doc.AgentMeta.Applicability.UseWhen)
	if got, want := doc.AgentMeta.MetaVersion, 1; got != want {
		t.Fatalf("agent_meta.meta_version = %d, want %d", got, want)
	}
	assertStringSlicesEqual(t, doc.AgentMeta.Priority, DefaultPriority())
}

func TestNormalizeV1PreservesUnknownFieldsOnMarshal(t *testing.T) {
	raw := `{
		"guidance":"with extras",
		"x_top":{"keep":true},
		"format_rules":{"x_format":"retained"},
		"outline":{"enabled":true,"sections":[{"level":2,"title":"Known","x_section":42}],"x_outline":"retained"},
		"agent_meta":{"meta_version":1,"priority":["outline"],"x_agent":{"future":true}}
	}`

	doc, err := Normalize(SchemaVersionParadigmDoc, raw, "")
	if err != nil {
		t.Fatalf("Normalize v1 with extras: %v", err)
	}
	encoded, err := json.Marshal(doc)
	if err != nil {
		t.Fatalf("Marshal normalized doc: %v", err)
	}

	var top map[string]json.RawMessage
	if err := json.Unmarshal(encoded, &top); err != nil {
		t.Fatalf("Unmarshal top: %v", err)
	}
	assertRawPresent(t, top, "x_top")

	var formatRules map[string]json.RawMessage
	if err := json.Unmarshal(top["format_rules"], &formatRules); err != nil {
		t.Fatalf("Unmarshal format_rules: %v", err)
	}
	assertRawPresent(t, formatRules, "x_format")

	var outline map[string]json.RawMessage
	if err := json.Unmarshal(top["outline"], &outline); err != nil {
		t.Fatalf("Unmarshal outline: %v", err)
	}
	assertRawPresent(t, outline, "x_outline")

	var sections []map[string]json.RawMessage
	if err := json.Unmarshal(outline["sections"], &sections); err != nil {
		t.Fatalf("Unmarshal outline.sections: %v", err)
	}
	assertRawPresent(t, sections[0], "x_section")

	var agentMeta map[string]json.RawMessage
	if err := json.Unmarshal(top["agent_meta"], &agentMeta); err != nil {
		t.Fatalf("Unmarshal agent_meta: %v", err)
	}
	assertRawPresent(t, agentMeta, "x_agent")
}

func TestNormalizeV1ValidationFailureIncludesFieldPaths(t *testing.T) {
	raw := `{
		"outline":{"enabled":true,"sections":[{"level":7,"title":"Too deep"}]},
		"agent_meta":{"meta_version":1,"priority":["unknown_axis"]}
	}`

	_, err := Normalize(SchemaVersionParadigmDoc, raw, "")
	if err == nil {
		t.Fatal("expected validation error")
	}
	msg := err.Error()
	for _, want := range []string{"outline.sections[0].level", "agent_meta.priority[0]"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("error %q does not contain field path %q", msg, want)
		}
	}
}

func assertNonNilStringSlice(t *testing.T, name string, value []string) {
	t.Helper()
	if value == nil {
		t.Fatalf("%s is nil", name)
	}
}

func assertStringSlicesEqual(t *testing.T, got []string, want []string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("slice len = %d, want %d: got %#v want %#v", len(got), len(want), got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("slice[%d] = %q, want %q", i, got[i], want[i])
		}
	}
}

func assertRawPresent(t *testing.T, obj map[string]json.RawMessage, key string) {
	t.Helper()
	if _, ok := obj[key]; !ok {
		t.Fatalf("missing raw key %q in %#v", key, obj)
	}
}
