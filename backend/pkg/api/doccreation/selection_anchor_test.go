package doccreation

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// ST 用例 B-MD-1 抓获的真实事故回归：前端一直以顶层 selection_anchor 发送
// 文本锚，而 CreatePlanRequest 曾没有该字段——锚点被绑定层静默丢弃，
// replace_range 盲跑，模型求助文案被存成 proposal。此处锁定两道修复：
// ① 顶层锚点必须落入 plan_json.selection_anchor（消费端唯一读取位置）；
// ② replace_range 无锚点时 fail-closed，不许进入生成。

func TestCreatePlanMergesTopLevelSelectionAnchor(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()

	plan, err := svc.CreatePlan(userID, CreatePlanRequest{
		Goal:            "把这句话改写为主动语态",
		OperationIntent: "replace_range",
		SelectionAnchor: json.RawMessage(`{"type":"text_context_v1","selected_text":"这个流程被执行了很多年。","prefix":"前文。","suffix":"后文。"}`),
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	if plan.OperationIntent != "replace_range" {
		t.Fatalf("operation_intent = %q, want replace_range", plan.OperationIntent)
	}
	anchor := parsePlanSelectionAnchor(plan.PlanJSON)
	if anchor == nil {
		t.Fatalf("plan_json.selection_anchor 未落库: %s", plan.PlanJSON)
	}
	if anchor.SelectedText != "这个流程被执行了很多年。" || anchor.Prefix != "前文。" || anchor.Suffix != "后文。" {
		t.Fatalf("anchor 内容不符: %+v", anchor)
	}
}

func TestCreatePlanAnchorPreservesExistingPlanJSON(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))

	plan, err := svc.CreatePlan(uuid.New(), CreatePlanRequest{
		Goal:            "改写",
		PlanJSON:        json.RawMessage(`{"ui_mode":"live"}`),
		SelectionAnchor: json.RawMessage(`{"type":"text_context_v1","selected_text":"x","prefix":"","suffix":""}`),
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal([]byte(plan.PlanJSON), &payload); err != nil {
		t.Fatalf("plan_json 非法: %v", err)
	}
	if payload["ui_mode"] != "live" {
		t.Fatalf("plan_json 原有键被覆盖: %s", plan.PlanJSON)
	}
	if payload["selection_anchor"] == nil {
		t.Fatalf("selection_anchor 未合并: %s", plan.PlanJSON)
	}
}

func TestCreatePlanRejectsMalformedAnchor(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	_, err := svc.CreatePlan(uuid.New(), CreatePlanRequest{
		Goal:            "改写",
		SelectionAnchor: json.RawMessage(`"not-an-object`),
	})
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("坏锚点应拒绝, got %v", err)
	}
}

func TestPrepareDocAgentRequestFailsClosedOnAnchorlessReplaceRange(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()

	// 直接落一条无锚点的 replace_range plan（模拟旧客户端/旧数据）
	plan, err := svc.CreatePlan(userID, CreatePlanRequest{Goal: "改写", OperationIntent: "replace_range"})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	_, err = svc.prepareDocAgentRequestContextWithRepo(svc.repo, userID, plan.ID)
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("无锚点 replace_range 必须 fail-closed, got %v", err)
	}
	if err != nil && !strings.Contains(err.Error(), "selection_anchor") {
		t.Fatalf("错误信息应指明缺锚点: %v", err)
	}
}
