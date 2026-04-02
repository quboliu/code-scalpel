package agent

import "context"

// AbortController provides hierarchical cancellation for agent execution.
//
// Three patterns:
//   - Child: parent cancel propagates to child; child cancel does NOT affect parent.
//   - Sibling: a shared cancel source for a batch of tools — one failure cancels all.
//   - WithTimeout: child with a deadline.
type AbortController struct {
	ctx    context.Context
	cancel context.CancelFunc
}

// NewAbortController creates a root controller from an existing context.
func NewAbortController(parent context.Context) *AbortController {
	ctx, cancel := context.WithCancel(parent)
	return &AbortController{ctx: ctx, cancel: cancel}
}

// Child creates a child controller. Canceling the child does not cancel the parent.
func (a *AbortController) Child() *AbortController {
	ctx, cancel := context.WithCancel(a.ctx)
	return &AbortController{ctx: ctx, cancel: cancel}
}

// SiblingGroup creates a shared abort source for a batch of concurrent operations.
// Calling cancelSiblings() cancels all operations in the group without affecting
// the parent. Canceling the parent also cancels the group.
func (a *AbortController) SiblingGroup() (group *AbortController, cancelSiblings context.CancelFunc) {
	ctx, cancel := context.WithCancel(a.ctx)
	return &AbortController{ctx: ctx, cancel: cancel}, cancel
}

// Context returns the underlying context.
func (a *AbortController) Context() context.Context { return a.ctx }

// Cancel cancels this controller and all its children.
func (a *AbortController) Cancel() { a.cancel() }

// Done returns a channel that is closed when this controller is canceled.
func (a *AbortController) Done() <-chan struct{} { return a.ctx.Done() }

// Err returns the cancellation error, or nil if still active.
func (a *AbortController) Err() error { return a.ctx.Err() }
