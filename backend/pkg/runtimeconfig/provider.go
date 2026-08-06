package runtimeconfig

import (
	"context"
	"fmt"
	"strings"

	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

type DynamicCompletionProvider struct {
	store *Store
}

func NewDynamicCompletionProvider(store *Store) *DynamicCompletionProvider {
	return &DynamicCompletionProvider{store: store}
}

func (p *DynamicCompletionProvider) Name() string {
	snap, err := p.snapshot(context.Background())
	if err != nil || snap.Generation.Provider == "" {
		return "configured"
	}
	return snap.Generation.Provider
}

func (p *DynamicCompletionProvider) Available() bool {
	provider, _, err := p.provider(context.Background())
	return err == nil && provider != nil && provider.Available()
}

func (p *DynamicCompletionProvider) Complete(ctx context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	provider, snap, err := p.provider(ctx)
	if err != nil {
		return nil, err
	}
	req.Model = snap.Generation.Model
	return provider.Complete(ctx, req)
}

func (p *DynamicCompletionProvider) CompleteStream(ctx context.Context, req generationruntime.CompletionRequest, cb generationruntime.StreamCallback) error {
	provider, snap, err := p.provider(ctx)
	if err != nil {
		return err
	}
	streaming, ok := provider.(generationruntime.StreamingProvider)
	if !ok {
		return fmt.Errorf("provider %s does not support streaming", provider.Name())
	}
	req.Model = snap.Generation.Model
	return streaming.CompleteStream(ctx, req, cb)
}

func (p *DynamicCompletionProvider) CompleteChat(ctx context.Context, req generationruntime.ChatCompletionRequest) (*generationruntime.ChatCompletionResult, error) {
	provider, snap, err := p.provider(ctx)
	if err != nil {
		return nil, err
	}
	fc, ok := provider.(generationruntime.FunctionCallingProvider)
	if !ok {
		return nil, fmt.Errorf("provider %s does not support function calling", provider.Name())
	}
	req.Model = snap.Generation.Model
	return fc.CompleteChat(ctx, req)
}

func (p *DynamicCompletionProvider) CompleteChatStream(ctx context.Context, req generationruntime.ChatCompletionRequest, cb generationruntime.ChatStreamCallback) (*generationruntime.ChatCompletionResult, error) {
	provider, snap, err := p.provider(ctx)
	if err != nil {
		return nil, err
	}
	fc, ok := provider.(generationruntime.FunctionCallingProvider)
	if !ok {
		return nil, fmt.Errorf("provider %s does not support function calling", provider.Name())
	}
	req.Model = snap.Generation.Model
	return fc.CompleteChatStream(ctx, req, cb)
}

func (p *DynamicCompletionProvider) CompleteChatStreamEvents(ctx context.Context, req generationruntime.ChatCompletionRequest) (<-chan generationruntime.ChatStreamEvent, error) {
	provider, snap, err := p.provider(ctx)
	if err != nil {
		return nil, err
	}
	streaming, ok := provider.(generationruntime.StreamingFunctionCallingProvider)
	if !ok {
		return nil, fmt.Errorf("provider %s does not support streaming function calling", provider.Name())
	}
	req.Model = snap.Generation.Model
	return streaming.CompleteChatStreamEvents(ctx, req)
}

func (p *DynamicCompletionProvider) provider(ctx context.Context) (generationruntime.CompletionProvider, Snapshot, error) {
	snap, err := p.snapshot(ctx)
	if err != nil {
		return nil, Snapshot{}, err
	}
	provider := snap.NewCompletionProvider()
	if provider == nil || !provider.Available() {
		return nil, snap, fmt.Errorf("generation provider %q is not configured", snap.Generation.Provider)
	}
	return provider, snap, nil
}

func (p *DynamicCompletionProvider) snapshot(ctx context.Context) (Snapshot, error) {
	if p == nil || p.store == nil {
		return Snapshot{}, fmt.Errorf("runtime config store is not configured")
	}
	return p.store.Effective(ctx)
}

type DynamicEmbeddingProvider struct {
	store *Store
}

func NewDynamicEmbeddingProvider(store *Store) *DynamicEmbeddingProvider {
	return &DynamicEmbeddingProvider{store: store}
}

func (p *DynamicEmbeddingProvider) Name() string {
	snap, err := p.snapshot(context.Background())
	if err != nil || snap.Embedding.Provider == "" {
		return "configured-embedding"
	}
	return snap.Embedding.Provider
}

func (p *DynamicEmbeddingProvider) Available() bool {
	provider, _, err := p.provider(context.Background())
	return err == nil && provider != nil && provider.Available()
}

func (p *DynamicEmbeddingProvider) Dimensions() int {
	snap, err := p.snapshot(context.Background())
	if err != nil {
		return 0
	}
	return snap.Embedding.Dimensions
}

func (p *DynamicEmbeddingProvider) Model() string {
	snap, err := p.snapshot(context.Background())
	if err != nil {
		return "unknown"
	}
	if model := strings.TrimSpace(snap.Embedding.Model); model != "" {
		return model
	}
	return "unknown"
}

func (p *DynamicEmbeddingProvider) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	provider, _, err := p.provider(ctx)
	if err != nil {
		return nil, err
	}
	return provider.Embed(ctx, texts)
}

func (p *DynamicEmbeddingProvider) provider(ctx context.Context) (generationruntime.EmbeddingProvider, Snapshot, error) {
	snap, err := p.snapshot(ctx)
	if err != nil {
		return nil, Snapshot{}, err
	}
	provider := snap.NewEmbeddingProvider()
	if provider == nil || !provider.Available() {
		return nil, snap, fmt.Errorf("embedding provider %q is not configured", snap.Embedding.Provider)
	}
	return provider, snap, nil
}

func (p *DynamicEmbeddingProvider) snapshot(ctx context.Context) (Snapshot, error) {
	if p == nil || p.store == nil {
		return Snapshot{}, fmt.Errorf("runtime config store is not configured")
	}
	return p.store.Effective(ctx)
}
