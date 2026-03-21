package rag

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// Pipeline orchestrates the full RAG flow: retrieve → assemble → generate.
type Pipeline struct {
	retriever   *HybridRetriever
	assembler   *ContextAssembler
	neo4jClient *neo4j.Client
	llmProvider generation.CompletionProvider
	llmModel    string
}

// NewPipeline creates a RAG pipeline with all components.
func NewPipeline(
	neo4jClient *neo4j.Client,
	embeddingProvider generation.EmbeddingProvider,
	llmProvider generation.CompletionProvider,
	llmModel string,
	filesService *files.Service,
) *Pipeline {
	return &Pipeline{
		retriever:   NewHybridRetriever(neo4jClient, embeddingProvider),
		assembler:   NewContextAssembler(filesService, 12000),
		neo4jClient: neo4jClient,
		llmProvider: llmProvider,
		llmModel:    llmModel,
	}
}

// Answer performs the full RAG pipeline and returns a complete answer.
func (p *Pipeline) Answer(ctx context.Context, projectID, question string, history []generation.Message) (*AnswerResult, error) {
	if p.llmProvider == nil || !p.llmProvider.Available() {
		return nil, fmt.Errorf("LLM provider is not configured")
	}

	// Step 1: Retrieve relevant code entities
	results, err := p.retriever.Retrieve(ctx, projectID, question, 10)
	if err != nil {
		slog.Warn("RAG retrieval failed, falling back to graph-only QA", "error", err)
		results = nil
	}

	// Step 2: Get graph schema for context
	schema, err := p.neo4jClient.GetGraphSchema(ctx, projectID)
	if err != nil {
		slog.Warn("failed to get graph schema", "error", err)
		schema = ""
	}

	// Step 3: Assemble context
	contextStr, err := p.assembler.Assemble(ctx, projectID, results, schema)
	if err != nil {
		slog.Warn("context assembly failed", "error", err)
		contextStr = ""
	}

	// Step 4: Generate answer with LLM
	systemPrompt := buildRAGSystemPrompt(contextStr, schema)

	completion, err := p.llmProvider.Complete(ctx, generation.CompletionRequest{
		Model:        p.llmModel,
		SystemPrompt: systemPrompt,
		UserPrompt:   question,
		History:      history,
	})
	if err != nil {
		return nil, fmt.Errorf("LLM completion failed: %w", err)
	}

	// Step 5: Extract answer and cypher
	answer := completion.Content
	cypher := extractCypherFromContent(answer)

	// Build sources for response
	sources := make([]RetrievalSource, 0, len(results))
	for _, r := range results {
		sources = append(sources, RetrievalSource{
			Name:          r.Name,
			QualifiedName: r.QualifiedName,
			EntityType:    r.EntityType,
			File:          r.File,
			StartLine:     r.StartLine,
			EndLine:       r.EndLine,
			Score:         r.Score,
			Source:        r.Source,
		})
	}

	return &AnswerResult{
		Answer:  answer,
		Cypher:  cypher,
		Sources: sources,
	}, nil
}

// AnswerResult contains the complete RAG pipeline output.
type AnswerResult struct {
	Answer  string
	Cypher  string
	Sources []RetrievalSource
}

// Retrieve runs the retrieval stage of the RAG pipeline and returns ranked results.
func (p *Pipeline) Retrieve(ctx context.Context, projectID, question string) ([]RetrievalResult, error) {
	return p.retriever.Retrieve(ctx, projectID, question, 10)
}

// AssembleContext assembles retrieved results into a formatted context string.
func (p *Pipeline) AssembleContext(ctx context.Context, projectID string, results []RetrievalResult, schema string) (string, error) {
	return p.assembler.Assemble(ctx, projectID, results, schema)
}

// BuildSystemPrompt creates the system prompt from context and schema.
func (p *Pipeline) BuildSystemPrompt(contextStr, schema string) string {
	return buildRAGSystemPrompt(contextStr, schema)
}

func buildRAGSystemPrompt(contextStr, schema string) string {
	var sb strings.Builder
	sb.WriteString(`你是一个代码知识图谱问答助手。你可以使用以下信息来回答问题：

1. 代码知识图谱（结构关系、调用链、类型层次）
2. 语义检索到的相关代码片段
3. 项目结构和包关系

请基于提供的上下文准确回答问题。如果上下文不足以回答，请明确说明。
引用代码时请注明文件路径和行号。

如果需要查询图谱来获取结构性信息，请生成 Cypher 查询（放在 ` + "```cypher" + ` 代码块中）。

## Cypher 生成规则

- 所有查询必须包含 WHERE n.project_id = $projectId（$projectId 会自动注入）
- 只能使用 MATCH、RETURN、WHERE、WITH、ORDER BY、SKIP、LIMIT、OPTIONAL MATCH、UNWIND、UNION
- 禁止使用 CREATE、DELETE、SET、MERGE、REMOVE、DROP 等写操作
- 结果数量用 LIMIT 限制，建议不超过 50

`)

	if contextStr != "" {
		sb.WriteString("## 检索到的上下文\n\n")
		sb.WriteString(contextStr)
		sb.WriteString("\n")
	}

	return sb.String()
}

func extractCypherFromContent(content string) string {
	// Reuse the same regex pattern as the existing service
	const marker = "```cypher"
	idx := strings.Index(content, marker)
	if idx < 0 {
		return ""
	}
	rest := content[idx+len(marker):]
	endIdx := strings.Index(rest, "```")
	if endIdx < 0 {
		return ""
	}
	return strings.TrimSpace(rest[:endIdx])
}
