package artifact

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
)

const (
	mermaidValidationModeLLM                   = "llm"
	mermaidValidationModeLLMRepaired           = "llm_repaired"
	mermaidValidationModeDeterministicFallback = "deterministic_fallback"
	mermaidValidationModePlaceholder           = "placeholder"
	mermaidValidationModeLLMUnvalidated        = "llm_unvalidated"
)

type mermaidSourceValidatorFunc func(ctx context.Context, engine, source string) error

var defaultMermaidSourceValidator mermaidSourceValidatorFunc = diagramsets.ValidateEngineSource

type validatedMermaidResult struct {
	Source         string
	ValidationMode string
}

func generateValidatedMermaid(ctx context.Context, provider TextGenerationProvider, model string, project ProjectInfo, analysisVersion string, evidence ProjectEvidence, paradigm ArtifactParadigm) (validatedMermaidResult, error) {
	if provider == nil {
		return validatedMermaidResult{}, fmt.Errorf("diagram generation provider is not configured")
	}
	const systemPrompt = "你是 Code Scalpel 的 Draw Agent。只输出 mermaid flowchart 源码，使用项目事实能支持的高层架构，不编造具体调用关系。"
	result, err := provider.Complete(ctx, TextGenerationRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   buildDiagramPrompt(project, analysisVersion, evidence, paradigm),
	})
	if err != nil {
		return validatedMermaidResult{}, err
	}
	if strings.TrimSpace(result.Content) == "" {
		return fallbackValidatedMermaid(ctx, project, evidence)
	}

	source := normalizeMermaidSource(result.Content, project.Name)
	status, vErr := validateMermaidForPublish(ctx, source)
	switch status {
	case mermaidValidationAccepted:
		return validatedMermaidResult{Source: source, ValidationMode: mermaidValidationModeLLM}, nil
	case mermaidValidationSkippedUnavailable:
		return validatedMermaidResult{Source: source, ValidationMode: mermaidValidationModeLLMUnvalidated}, nil
	}

	repairPrompt := fmt.Sprintf(`上一版 mermaid 源码渲染校验失败，请修复。

校验反馈（渲染服务返回的错误信息）：
%s

上一版内容：
%s

请只输出修复后的完整 mermaid 源码，不要解释，不要代码围栏。`, vErr.Error(), source)

	repaired, err := provider.Complete(ctx, TextGenerationRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   repairPrompt,
	})
	if err == nil {
		repairedSource := normalizeMermaidSource(repaired.Content, project.Name)
		status, _ = validateMermaidForPublish(ctx, repairedSource)
		switch status {
		case mermaidValidationAccepted:
			return validatedMermaidResult{Source: repairedSource, ValidationMode: mermaidValidationModeLLMRepaired}, nil
		case mermaidValidationSkippedUnavailable:
			return validatedMermaidResult{Source: repairedSource, ValidationMode: mermaidValidationModeLLMUnvalidated}, nil
		}
	}

	return fallbackValidatedMermaid(ctx, project, evidence)
}

type mermaidValidationStatus int

const (
	mermaidValidationAccepted mermaidValidationStatus = iota
	mermaidValidationSkippedUnavailable
	mermaidValidationRejected
)

func validateMermaidForPublish(ctx context.Context, source string) (mermaidValidationStatus, error) {
	err := defaultMermaidSourceValidator(ctx, "mermaid", source)
	if err == nil {
		return mermaidValidationAccepted, nil
	}
	if errors.Is(err, diagramsets.ErrRenderBackendUnavailable) {
		return mermaidValidationSkippedUnavailable, nil
	}
	return mermaidValidationRejected, err
}

func fallbackValidatedMermaid(ctx context.Context, project ProjectInfo, evidence ProjectEvidence) (validatedMermaidResult, error) {
	if diagram, ok := buildPackageGraphMermaid(evidence, defaultMermaidOptions()); ok {
		source := normalizeMermaidSource(diagram.Block, project.Name)
		status, err := validateMermaidForPublish(ctx, source)
		if status == mermaidValidationAccepted || status == mermaidValidationSkippedUnavailable {
			return validatedMermaidResult{Source: source, ValidationMode: mermaidValidationModeDeterministicFallback}, nil
		}
		if err != nil {
			// Deterministic graph output should be renderable. If it is not,
			// fall through to the smaller placeholder instead of publishing it.
		}
	}

	source := placeholderMermaidSource(project.Name)
	status, err := validateMermaidForPublish(ctx, source)
	if status == mermaidValidationAccepted || status == mermaidValidationSkippedUnavailable {
		return validatedMermaidResult{Source: source, ValidationMode: mermaidValidationModePlaceholder}, nil
	}
	if err != nil {
		return validatedMermaidResult{}, fmt.Errorf("placeholder mermaid failed render validation: %w", err)
	}
	return validatedMermaidResult{}, fmt.Errorf("placeholder mermaid failed render validation")
}

var mermaidFenceMarkerPattern = regexp.MustCompile("(?i)```\\s*[a-z0-9_-]*")

func normalizeMermaidSource(content string, projectName string) string {
	content = strings.TrimSpace(content)
	content = mermaidFenceMarkerPattern.ReplaceAllString(content, "")
	content = strings.ReplaceAll(content, "```", "")
	content = strings.TrimSpace(dedupeLeadingMermaidHeaders(content))
	if content == "" {
		content = placeholderMermaidSource(projectName)
	}
	if !startsWithMermaidHeader(content) {
		content = "flowchart TD\n" + content
	}
	return content
}

func dedupeLeadingMermaidHeaders(content string) string {
	lines := strings.Split(content, "\n")
	out := make([]string, 0, len(lines))
	seenHeader := false
	inLeading := true
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if inLeading && trimmed == "" {
			continue
		}
		if inLeading && isMermaidHeaderLine(trimmed) {
			if seenHeader {
				continue
			}
			seenHeader = true
			out = append(out, trimmed)
			continue
		}
		inLeading = false
		out = append(out, line)
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}

func startsWithMermaidHeader(content string) bool {
	lines := strings.Split(strings.TrimSpace(content), "\n")
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		return isMermaidHeaderLine(trimmed)
	}
	return false
}

func isMermaidHeaderLine(line string) bool {
	fields := strings.Fields(strings.ToLower(strings.TrimSpace(line)))
	if len(fields) == 0 {
		return false
	}
	return fields[0] == "flowchart" || fields[0] == "graph"
}

func placeholderMermaidSource(projectName string) string {
	name := strings.TrimSpace(projectName)
	if name == "" {
		name = "项目"
	}
	return fmt.Sprintf("flowchart TD\n  A[%s] --> B[\"模块视图\"]", mermaidQuote(name))
}
