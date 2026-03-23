package rag

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// ContextAssembler builds structured LLM context from retrieval results.
type ContextAssembler struct {
	filesService *files.Service
	neo4jClient  *neo4j.Client
	maxTokens    int // approximate token budget for context
}

// NewContextAssembler creates a context assembler that can extract source code.
func NewContextAssembler(filesService *files.Service, neo4jClient *neo4j.Client, maxTokens int) *ContextAssembler {
	if maxTokens <= 0 {
		maxTokens = 12000
	}
	return &ContextAssembler{
		filesService: filesService,
		neo4jClient:  neo4jClient,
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
// For Method entities, it also injects the parent struct's source as context prefix.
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

		snippet := strings.Join(lines[start:end], "\n")

		// 父上下文注入：Method 类型自动包含所属结构体定义
		if r.EntityType == "Method" && a.neo4jClient != nil {
			parentSnippet := a.getParentSnippet(ctx, projectID, r.EntityID)
			if parentSnippet != "" {
				snippet = parentSnippet + "\n\n// --- method implementation ---\n\n" + snippet
			}
		}

		r.Snippet = snippet
	}
}

// getParentSnippet retrieves the parent struct's source code snippet for a method.
func (a *ContextAssembler) getParentSnippet(ctx context.Context, projectID, entityID string) string {
	parent, err := a.neo4jClient.GetParentEntity(ctx, projectID, entityID)
	if err != nil || parent == nil {
		return ""
	}
	if parent.File == "" || parent.StartLine == 0 {
		return ""
	}

	content, err := a.filesService.GetContentByProjectID(ctx, projectID, parent.File)
	if err != nil {
		return ""
	}

	lines := strings.Split(content, "\n")
	start := parent.StartLine - 1
	end := parent.EndLine
	if start < 0 {
		start = 0
	}
	if end > len(lines) {
		end = len(lines)
	}
	if end <= start {
		return ""
	}
	// 父结构体定义通常较短，限制 30 行
	const maxParentLines = 30
	if end-start > maxParentLines {
		end = start + maxParentLines
	}
	return fmt.Sprintf("// parent: %s (%s)\n%s", parent.Name, parent.File, strings.Join(lines[start:end], "\n"))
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
