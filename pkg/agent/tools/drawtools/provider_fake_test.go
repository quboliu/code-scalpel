package drawtools

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// fakeSequenceProvider replays a fixed sequence of completions and records the
// requests it saw. Shared by the drawio / excalidraw / general repair tests.
type fakeSequenceProvider struct {
	responses []string
	requests  []agent.CompletionRequest
	calls     int
}

func (p *fakeSequenceProvider) Name() string { return "fake-sequence" }

func (p *fakeSequenceProvider) Available() bool { return true }

func (p *fakeSequenceProvider) Complete(_ context.Context, req agent.CompletionRequest) (*agent.CompletionResult, error) {
	p.requests = append(p.requests, req)
	content := p.responses[len(p.responses)-1]
	if p.calls < len(p.responses) {
		content = p.responses[p.calls]
	}
	p.calls++
	return &agent.CompletionResult{Content: content}, nil
}
