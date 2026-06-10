package agent

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

// TestBroadcaster_LateSubscriberReceivesTerminal 复刻并锁死"迟到订阅者"竞态：
// RunAnalyze 异步启动后调用方才 Subscribe，若会话已终止（mock 使分析秒完），
// 终止事件早已发完；不补发则 `for evt := range ch` 永久阻塞（CI -race 下 TestEventBroadcasting
// 卡 10 分钟超时的真因，且生产 SSE late-subscriber 同病）。修复后迟到订阅者必须仍收到终止事件。
func TestBroadcaster_LateSubscriberReceivesTerminal(t *testing.T) {
	b := newBroadcaster()
	sessionID := uuid.New()

	// 终止事件在任何订阅者注册之前发出。
	b.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success"}})

	// 迟到订阅者。
	ch := b.Subscribe(sessionID)
	defer b.Unsubscribe(sessionID, ch)

	select {
	case evt := <-ch:
		if evt.Type != "session_done" {
			t.Fatalf("迟到订阅者应补发 session_done，实际 %q", evt.Type)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("迟到订阅者未收到终止事件——生产中会永久 hang")
	}
}

// TestBroadcaster_TerminalRetentionBounded 验证终止事件记录有界，不随会话数无限增长。
func TestBroadcaster_TerminalRetentionBounded(t *testing.T) {
	b := newBroadcaster()
	for i := 0; i < terminalRetentionCap+50; i++ {
		b.emit(uuid.New(), Event{Type: "session_done", Data: SessionDoneData{Status: "success"}})
	}
	b.mu.Lock()
	gotMap, gotOrder := len(b.terminal), len(b.terminalOrder)
	b.mu.Unlock()
	if gotMap > terminalRetentionCap || gotOrder > terminalRetentionCap {
		t.Fatalf("终止事件记录未有界：map=%d order=%d cap=%d", gotMap, gotOrder, terminalRetentionCap)
	}
}
