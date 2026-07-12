package drawtools

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
)

// This file mirrors drawio_xml.go's completeDrawioXMLWithRepair control flow
// (generate -> validate -> on failure feed the error back for one repair
// retry -> validate again -> hard error if still invalid) for the "generic"
// generate_diagram_source / modify_diagram_source branches — mermaid,
// plantuml, d2 (task scope), plus graphviz as a zero-cost bonus since
// go-graphviz already renders it in-process with no server dependency.
//
// Real incident this closes: an AI mermaid generation produced a
// `note[A] : "..."` construct — valid nowhere except sequenceDiagram, but the
// only post-processing on this path was stripCodeFence(), so it reached the
// canvas verbatim and mermaid.js threw a raw parse error with no recovery.
// stripCodeFence() alone is not validation; it only trims a wrapping ```
// fence, it does not look at the DSL inside.

// validatedGeneralEngines is the set of engines that get the real-render
// validate+repair treatment on the generic (non-drawio, non-excalidraw)
// branch. markmap is intentionally excluded (markdown-tolerant, hard parse
// errors are rare, not worth the extra render round-trip); drawio/excalidraw
// never reach this code path — they have their own dedicated pipelines.
var validatedGeneralEngines = map[string]bool{
	"mermaid":  true,
	"plantuml": true,
	"d2":       true,
	"graphviz": true,
}

// sourceValidatorFunc abstracts diagramsets.ValidateEngineSource so tests can
// substitute a fake render backend instead of hitting real containers.
type sourceValidatorFunc func(ctx context.Context, engine, source string) error

// defaultSourceValidator is swapped out in tests.
var defaultSourceValidator sourceValidatorFunc = diagramsets.ValidateEngineSource

// completeGeneralSourceWithRepair generates DSL source for engines outside
// the drawio/excalidraw dedicated pipelines, then — for engines in
// validatedGeneralEngines — runs it through a real render pass. On failure it
// feeds the render diagnostic plus the previous source back to the LLM for
// exactly one repair attempt, then validates once more. It returns a hard
// error (never silently accepts bad content) if the repaired source still
// fails. Engines outside validatedGeneralEngines (e.g. markmap) pass through
// unchanged after the first generation, matching today's behavior.
func completeGeneralSourceWithRepair(ctx context.Context, llm agent.CompletionProvider, model, systemPrompt, userPrompt, engine string) (string, error) {
	content, err := completeGeneralSourceOnce(ctx, llm, model, systemPrompt, userPrompt)
	if err != nil {
		return "", err
	}
	if !validatedGeneralEngines[strings.ToLower(strings.TrimSpace(engine))] {
		return content, nil
	}

	vErr := validateRenderableSource(ctx, engine, content)
	if vErr == nil {
		return content, nil
	}

	repairPrompt := fmt.Sprintf(`上一版 %s 源码渲染校验失败，请修复。

校验反馈（渲染服务返回的错误信息）：
%s

上一版内容：
%s

请只输出修复后的完整 %s 源码，不要解释，不要代码围栏。`, engine, vErr.Error(), content, engine)

	content, err = completeGeneralSourceOnce(ctx, llm, model, systemPrompt, repairPrompt)
	if err != nil {
		return "", err
	}
	if vErr2 := validateRenderableSource(ctx, engine, content); vErr2 != nil {
		return "", fmt.Errorf("%s source failed render validation after repair retry: %w", engine, vErr2)
	}
	return content, nil
}

func completeGeneralSourceOnce(ctx context.Context, llm agent.CompletionProvider, model, systemPrompt, userPrompt string) (string, error) {
	res, err := llm.Complete(ctx, agent.CompletionRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
		MaxTokens:    generationMaxOutputTokens,
		Temperature:  generationTemperature,
	})
	if err != nil {
		return "", err
	}
	return stripCodeFence(res.Content), nil
}

// validateRenderableSource calls the real render backend for engine/source.
// A backend-unavailable error (5xx / network failure / timeout) is treated
// as "skip validation" — nil is returned so a transient render-service
// hiccup never blocks or rewrites legitimate user content. Any other error
// is a genuine syntax/render failure in the source.
func validateRenderableSource(ctx context.Context, engine, source string) error {
	err := defaultSourceValidator(ctx, engine, source)
	if err == nil {
		return nil
	}
	if errors.Is(err, diagramsets.ErrRenderBackendUnavailable) {
		return nil
	}
	return err
}
