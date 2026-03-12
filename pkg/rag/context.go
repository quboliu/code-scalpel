package rag

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
)

// ContextAssembler builds structured LLM context from retrieval results.
type ContextAssembler struct {
	filesService *files.Service
	maxTokens    int // approximate token budget for context
}

// NewContextAssembler creates a context assembler that can extract source code.
func NewContextAssembler(filesService *files.Service, maxTokens int) *ContextAssembler {
	if maxTokens <= 0 {
		maxTokens = 12000
	}
	return &ContextAssembler{
		filesService: filesService,
		maxTokens:    maxTokens,
	}
}

// Assemble enriches retrieval results with source code and builds a structured context string.
func (a *ContextAssembler) Assemble(ctx context.Context, projectID string, results []RetrievalResult, schema string) (string, error) {
	// Enrich results with source code snippets
	a.enrichWithSourceCode(ctx, projectID, results)

	var sb strings.Builder
	sb.WriteString("## 相关代码实体\n\n")

	estimatedTokens := 0
	for i, r := range results {
		entry := formatResultEntry(i+1, r)
		entryTokens := len(entry) / 3 // rough token estimate
		if estimatedTokens+entryTokens > a.maxTokens {
			sb.WriteString(fmt.Sprintf("\n（共 %d 个相关结果，因上下文长度限制仅展示前 %d 个）\n", len(results), i))
			break
		}
		sb.WriteString(entry)
		estimatedTokens += entryTokens
	}

	if schema != "" {
		sb.WriteString("\n## 图谱 Schema\n\n")
		sb.WriteString(schema)
		sb.WriteString("\n")
	}

	return sb.String(), nil
}

// enrichWithSourceCode fetches actual source code for each result.
func (a *ContextAssembler) enrichWithSourceCode(ctx context.Context, projectID string, results []RetrievalResult) {
	if a.filesService == nil {
		return
	}

	for i := range results {
		r := &results[i]
		if r.File == "" || r.StartLine == 0 {
			continue
		}

		content, err := a.filesService.GetContentByProjectID(ctx, projectID, r.File)
		if err != nil {
			slog.Debug("failed to get source code for RAG context", "file", r.File, "error", err)
			continue
		}

		lines := strings.Split(content, "\n")
		start := r.StartLine - 1
		end := r.EndLine
		if start < 0 {
			start = 0
		}
		if end > len(lines) {
			end = len(lines)
		}
		if end <= start {
			continue
		}

		// Limit snippet size
		const maxSnippetLines = 60
		if end-start > maxSnippetLines {
			end = start + maxSnippetLines
		}

		r.Snippet = strings.Join(lines[start:end], "\n")
	}
}

// formatResultEntry formats a single retrieval result as markdown.
func formatResultEntry(rank int, r RetrievalResult) string {
	var sb strings.Builder

	sb.WriteString(fmt.Sprintf("### %d. %s: %s (相关度: %.2f)\n", rank, r.EntityType, r.Name, r.Score))

	if r.File != "" {
		if r.StartLine > 0 && r.EndLine > 0 {
			sb.WriteString(fmt.Sprintf("文件: %s:%d-%d\n", r.File, r.StartLine, r.EndLine))
		} else {
			sb.WriteString(fmt.Sprintf("文件: %s\n", r.File))
		}
	}

	if r.Signature != "" {
		sb.WriteString(fmt.Sprintf("签名: %s\n", r.Signature))
	}

	if r.QualifiedName != "" {
		sb.WriteString(fmt.Sprintf("全限定名: %s\n", r.QualifiedName))
	}

	if r.PackageName != "" {
		sb.WriteString(fmt.Sprintf("所属包: %s\n", r.PackageName))
	}

	if r.Relations != "" {
		sb.WriteString(fmt.Sprintf("关系: %s\n", r.Relations))
	}

	if r.Snippet != "" {
		sb.WriteString("\n```go\n")
		sb.WriteString(r.Snippet)
		sb.WriteString("\n```\n")
	}

	sb.WriteString("\n")
	return sb.String()
}
