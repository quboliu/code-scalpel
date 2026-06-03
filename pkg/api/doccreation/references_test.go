package doccreation

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

// TestMergeReferencesIntoPlanReq 验证共享 Composer 的结构化 @ 引用按 kind 折叠进
// CreatePlanRequest 既有字段（ADR 0015 切片 2 核心契约）。
func TestMergeReferencesIntoPlanReq(t *testing.T) {
	tpl := "11111111-1111-1111-1111-111111111111"
	p1 := "22222222-2222-2222-2222-222222222222"
	p2 := "33333333-3333-3333-3333-333333333333"
	d1 := "44444444-4444-4444-4444-444444444444"

	t.Run("三类引用各自折叠 + 与显式字段取并集去重", func(t *testing.T) {
		req := CreatePlanRequest{
			SourceProjectIDs: []string{p1},
			PlanJSON:         json.RawMessage(`{"diagram_set_ids":["` + d1 + `"],"keep":"me"}`),
			References: []Reference{
				{Kind: RefKindCodeset, ID: p1}, // 与显式重复 → 去重
				{Kind: RefKindCodeset, ID: p2},
				{Kind: RefKindDiagramSet, ID: d1}, // 与 plan_json 重复 → 去重
				{Kind: RefKindWritingParadigm, ID: tpl},
			},
		}
		mergeReferencesIntoPlanReq(&req)

		if !reflect.DeepEqual(req.SourceProjectIDs, []string{p1, p2}) {
			t.Fatalf("source_project_ids = %v, want [%s %s]", req.SourceProjectIDs, p1, p2)
		}
		if req.DocumentTemplateVersionID == nil || *req.DocumentTemplateVersionID != tpl {
			t.Fatalf("document_template_version_id = %v, want %s", req.DocumentTemplateVersionID, tpl)
		}
		got := diagramSetIDsFromPlanJSON(string(req.PlanJSON))
		if !reflect.DeepEqual(got, []string{d1}) {
			t.Fatalf("plan_json.diagram_set_ids = %v, want [%s]", got, d1)
		}
		// 保留 plan_json 其它键
		var payload map[string]any
		if err := json.Unmarshal(req.PlanJSON, &payload); err != nil {
			t.Fatalf("plan_json not valid json: %v", err)
		}
		if payload["keep"] != "me" {
			t.Fatalf("plan_json lost sibling key: %v", payload)
		}
	})

	t.Run("无引用则不动 req", func(t *testing.T) {
		req := CreatePlanRequest{SourceProjectIDs: []string{p1}, PlanJSON: json.RawMessage(`{}`)}
		mergeReferencesIntoPlanReq(&req)
		if !reflect.DeepEqual(req.SourceProjectIDs, []string{p1}) {
			t.Fatalf("source_project_ids mutated: %v", req.SourceProjectIDs)
		}
		if req.DocumentTemplateVersionID != nil {
			t.Fatalf("template version id should stay nil")
		}
	})

	t.Run("未知 kind 被丢弃", func(t *testing.T) {
		req := CreatePlanRequest{
			References: []Reference{
				{Kind: "diagram_paradigm", ID: tpl}, // doc 表面不支持
				{Kind: "", ID: p1},                   // 空 kind
				{Kind: RefKindCodeset, ID: ""},       // 空 id
			},
		}
		mergeReferencesIntoPlanReq(&req)
		if len(req.SourceProjectIDs) != 0 {
			t.Fatalf("expected no project ids, got %v", req.SourceProjectIDs)
		}
		if req.DocumentTemplateVersionID != nil {
			t.Fatalf("expected nil template version id")
		}
	})

	t.Run("writing_paradigm 单选：最后一个胜出", func(t *testing.T) {
		other := "55555555-5555-5555-5555-555555555555"
		req := CreatePlanRequest{
			References: []Reference{
				{Kind: RefKindWritingParadigm, ID: tpl},
				{Kind: RefKindWritingParadigm, ID: other},
			},
		}
		mergeReferencesIntoPlanReq(&req)
		if req.DocumentTemplateVersionID == nil || *req.DocumentTemplateVersionID != other {
			t.Fatalf("document_template_version_id = %v, want %s", req.DocumentTemplateVersionID, other)
		}
	})
}

// TestBuildGoalWithCommandPrompt 验证 / 命令 prompt 拌进 goal（arm-the-turn）。
func TestBuildGoalWithCommandPrompt(t *testing.T) {
	t.Run("空 prompt 原样返回 goal", func(t *testing.T) {
		if got := buildGoalWithCommandPrompt("写一篇文章", "  "); got != "写一篇文章" {
			t.Fatalf("got %q, want unchanged goal", got)
		}
	})
	t.Run("非空 prompt 拌入且含创作目标", func(t *testing.T) {
		got := buildGoalWithCommandPrompt("写一篇文章", "你是蒸馏助手")
		if !strings.Contains(got, "你是蒸馏助手") || !strings.Contains(got, "写一篇文章") {
			t.Fatalf("goal missing prompt or goal: %q", got)
		}
		if !strings.Contains(got, "命令指令") {
			t.Fatalf("goal missing command marker: %q", got)
		}
	})
}
