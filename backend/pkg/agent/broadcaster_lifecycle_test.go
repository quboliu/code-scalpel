package agent

import (
	"sync"
	"testing"

	"github.com/google/uuid"
)

func TestBroadcasterFirstTerminalWins(t *testing.T) {
	b := newBroadcaster()
	id := uuid.New()
	ch := b.Subscribe(id)
	defer b.Unsubscribe(id, ch)
	b.emit(id, Event{Type: "session_done", Data: SessionDoneData{Status: "canceled"}})
	b.emit(id, Event{Type: "session_done", Data: SessionDoneData{Status: "success"}})
	b.emit(id, Event{Type: "step_complete"})
	if len(ch) != 1 {
		t.Fatalf("received %d events after terminal, want only committed terminal", len(ch))
	}
	late := b.Subscribe(id)
	defer b.Unsubscribe(id, late)
	if got := (<-late).Data.(SessionDoneData).Status; got != "canceled" {
		t.Fatalf("late subscriber got %q, want canceled", got)
	}
}

func TestBroadcasterUnsubscribeWhileEmitting(t *testing.T) {
	b := newBroadcaster()
	for i := 0; i < 300; i++ {
		id := uuid.New()
		ch := b.Subscribe(id)
		start := make(chan struct{})
		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			<-start
			b.emit(id, Event{Type: "session_done", Data: SessionDoneData{Status: "canceled"}})
		}()
		go func() {
			defer wg.Done()
			<-start
			b.Unsubscribe(id, ch)
		}()
		close(start)
		wg.Wait()
	}
}
