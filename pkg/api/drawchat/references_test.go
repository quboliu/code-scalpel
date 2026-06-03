package drawchat

import (
	"context"
	"regexp"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// drainEvents 收集 channel 中的事件直到关闭。配合 resolveReferences 用。
func drainEvents(ch <-chan ChatEvent) []ChatEvent {
	var evs []ChatEvent
	for e := range ch {
		evs = append(evs, e)
	}
	return evs
}

// TestClipByBudget 覆盖按 rune 截断的预算逻辑（resolver 的载荷裁剪核心）。
func TestClipByBudget(t *testing.T) {
	cases := []struct {
		name        string
		in          string
		perItem     int
		remaining   int
		wantLen     int
		wantClipped bool
	}{
		{"未超限", "hello", 10, 100, 5, false},
		{"超单条上限", "hello world", 5, 100, 5, true},
		{"剩余额度更小", "hello world", 100, 3, 3, true},
		{"剩余为0按单条上限", "hello", 3, 0, 3, true},
		{"中文按rune截断", "你好世界你好", 3, 100, 3, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, clipped := clipByBudget(tc.in, tc.perItem, tc.remaining)
			if clipped != tc.wantClipped {
				t.Errorf("clipped=%v, want %v", clipped, tc.wantClipped)
			}
			if l := len([]rune(got)); l != tc.wantLen {
				t.Errorf("rune len=%d, want %d (got=%q)", l, tc.wantLen, got)
			}
		})
	}
}

// TestResolveReferences_Empty 验证空引用返回空串、不发事件。
func TestResolveReferences_Empty(t *testing.T) {
	svc := &Service{db: nil}
	out := make(chan ChatEvent, 4)
	go func() {
		defer close(out)
		got := svc.resolveReferences(context.Background(), uuid.New(), nil, out)
		if got != "" {
			t.Errorf("空引用应返回空串，got %q", got)
		}
	}()
	if evs := drainEvents(out); len(evs) != 0 {
		t.Errorf("空引用不应发事件，got %d", len(evs))
	}
}

// TestResolveReferences_CodesetHandle 验证 codeset 引用走句柄分支：
// owner 校验通过后只注 project_id 句柄，绝不 inline，并发 resolve_reference 事件。
func TestResolveReferences_CodesetHandle(t *testing.T) {
	db, mock, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	projectID := uuid.New()

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "owner_id"}).
			AddRow(projectID.String(), "我的仓库", userID.String()))

	svc := &Service{db: db}
	out := make(chan ChatEvent, 8)
	var got string
	go func() {
		defer close(out)
		got = svc.resolveReferences(context.Background(), userID,
			[]Reference{{Kind: RefKindCodeset, ID: projectID.String(), Label: "我的仓库"}}, out)
	}()
	evs := drainEvents(out)

	if !strings.Contains(got, "project_id="+projectID.String()) {
		t.Errorf("codeset 应注 project_id 句柄，got %q", got)
	}
	if !strings.Contains(got, "未 inline") {
		t.Errorf("codeset 应标注未 inline，got %q", got)
	}
	if len(evs) != 1 || evs[0].Type != "agent.tool_use" {
		t.Errorf("应发 1 个 agent.tool_use 事件，got %+v", evs)
	}
}

// TestResolveReferences_OwnerDrop 验证非自有引用被丢弃（DB 查无 → error → 跳过），
// 返回空串且不发事件（Fork-first 严校）。
func TestResolveReferences_OwnerDrop(t *testing.T) {
	db, mock, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	otherDiagram := uuid.New()

	// owner 不匹配 → 查无结果。
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "source", "owner_id"}))

	svc := &Service{db: db}
	out := make(chan ChatEvent, 8)
	var got string
	go func() {
		defer close(out)
		got = svc.resolveReferences(context.Background(), userID,
			[]Reference{{Kind: RefKindDiagramSet, ID: otherDiagram.String()}}, out)
	}()
	evs := drainEvents(out)

	if got != "" {
		t.Errorf("非自有引用应被丢弃返回空串，got %q", got)
	}
	if len(evs) != 0 {
		t.Errorf("被丢弃的引用不应发事件，got %d", len(evs))
	}
}

// TestResolveReferences_DiagramSetInline 验证 diagram_set 引用 owner 校验通过后
// inline 其图源码。
func TestResolveReferences_DiagramSetInline(t *testing.T) {
	db, mock, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	diagramID := uuid.New()
	source := "graph TD; A-->B;"

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "source", "owner_id"}).
			AddRow(diagramID.String(), "流程图", source, userID.String()))

	svc := &Service{db: db}
	out := make(chan ChatEvent, 8)
	var got string
	go func() {
		defer close(out)
		got = svc.resolveReferences(context.Background(), userID,
			[]Reference{{Kind: RefKindDiagramSet, ID: diagramID.String()}}, out)
	}()
	_ = drainEvents(out)

	if !strings.Contains(got, source) {
		t.Errorf("diagram_set 应 inline 图源码，got %q", got)
	}
	if !strings.Contains(got, "流程图") {
		t.Errorf("应含图集名称，got %q", got)
	}
}

// TestLoadCommandSkillPrompt 验证 arm-the-turn：按 slug + 可见性载入命令 skill 的 prompt。
func TestLoadCommandSkillPrompt(t *testing.T) {
	db, mock, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	wantPrompt := "蒸馏这篇文档的结构"

	cols := []string{"id", "slug", "name", "prompt", "visibility", "status", "owner_id"}
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows(cols).
			AddRow(uuid.New().String(), "distill", "蒸馏", wantPrompt,
				models.SkillVisibilitySystem, models.SkillStatusActive, nil))

	svc := &Service{db: db}
	got := svc.loadCommandSkillPrompt(userID, "distill")
	if got != wantPrompt {
		t.Errorf("命令 skill prompt：want %q, got %q", wantPrompt, got)
	}
}

// TestLoadCommandSkillPrompt_NilDBOrEmptySlug 验证 nil DB / 空 slug 返回空串（不 panic）。
func TestLoadCommandSkillPrompt_NilDBOrEmptySlug(t *testing.T) {
	svc := &Service{db: nil}
	if got := svc.loadCommandSkillPrompt(uuid.New(), "x"); got != "" {
		t.Errorf("nil DB 应返回空串，got %q", got)
	}
	db, _, sqlDB := newMockedDB(t)
	defer sqlDB.Close()
	svc2 := &Service{db: db}
	if got := svc2.loadCommandSkillPrompt(uuid.New(), "  "); got != "" {
		t.Errorf("空 slug 应返回空串，got %q", got)
	}
}
