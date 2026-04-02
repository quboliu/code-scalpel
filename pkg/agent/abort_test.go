package agent

import (
	"context"
	"testing"
	"time"
)

func TestAbortController_ChildIndependence(t *testing.T) {
	parent := NewAbortController(context.Background())
	child := parent.Child()

	// Cancel child should not cancel parent
	child.Cancel()

	select {
	case <-parent.Done():
		t.Error("parent should NOT be canceled when child is canceled")
	default:
		// expected
	}

	if child.Err() == nil {
		t.Error("child should be canceled")
	}
}

func TestAbortController_ParentCancelsChild(t *testing.T) {
	parent := NewAbortController(context.Background())
	child := parent.Child()

	parent.Cancel()

	select {
	case <-child.Done():
		// expected — parent cancel propagates to child
	case <-time.After(100 * time.Millisecond):
		t.Error("child should be canceled when parent is canceled")
	}
}

func TestAbortController_SiblingGroup(t *testing.T) {
	parent := NewAbortController(context.Background())
	group, cancelSiblings := parent.SiblingGroup()

	// Cancel siblings should not cancel parent
	cancelSiblings()

	select {
	case <-parent.Done():
		t.Error("parent should NOT be canceled when siblings are canceled")
	default:
		// expected
	}

	if group.Err() == nil {
		t.Error("sibling group should be canceled")
	}
}

func TestAbortController_ParentCancelsSiblingGroup(t *testing.T) {
	parent := NewAbortController(context.Background())
	group, _ := parent.SiblingGroup()

	parent.Cancel()

	select {
	case <-group.Done():
		// expected
	case <-time.After(100 * time.Millisecond):
		t.Error("sibling group should be canceled when parent is canceled")
	}
}
