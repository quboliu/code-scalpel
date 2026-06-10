package rag

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore"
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
		retriever:   NewHybridRetriever(neo4jstore.NewSearchAdapter(neo4jClient), embeddingProvider),
		assembler:   NewContextAssembler(filesService, neo4jClient, 12000),
		neo4jClient: neo4jClient,
		llmProvider: llmProvider,
		llmModel:    llmModel,
	}
}

// Answer performs the full RAG pipeline and returns a complete answer with pipeline metadata.
func (p *Pipeline) Answer(ctx context.Context, projectID, question string, history []generation.Message) (*AnswerResult, error) {
	if p.llmProvider == nil || !p.llmProvider.Available() {
		return nil, fmt.Errorf("LLM provider is not configured")
	}

	pipelineStart := time.Now()
	var pipelineSteps []PipelineStep

	// Step 1: Retrieve relevant code entities (three-way)
	retrieveStart := time.Now()
	results, retrievalMeta, err := p.retriever.Retrieve(ctx, projectID, question, 10)
	if err != nil {
		slog.Warn("RAG retrieval failed, falling back to graph-only QA", "error", err)
		results = nil
	}
	retrieveMs := time.Since(retrieveStart).Milliseconds()

	if retrievalMeta != nil {
		if retrievalMeta.VectorHits > 0 {
			pipelineSteps = append(pipelineSteps, PipelineStep{
				Name:       "向量语义检索",
				Channel:    "vector",
				HitCount:   retrievalMeta.VectorHits,
				DurationMs: retrievalMeta.VectorMs,
			})
		}
		if retrievalMeta.KeywordHits > 0 {
			pipelineSteps = append(pipelineSteps, PipelineStep{
				Name:       "全文关键词检索",
				Channel:    "keyword",
				HitCount:   retrievalMeta.KeywordHits,
				DurationMs: retrievalMeta.KeywordMs,
			})
		}
		if retrievalMeta.GraphHits > 0 {
			pipelineSteps = append(pipelineSteps, PipelineStep{
				Name:       "图谱邻居扩展",
				Channel:    "graph",
				HitCount:   retrievalMeta.GraphHits,
				DurationMs: retrievalMeta.GraphMs,
			})
		}
		pipelineSteps = append(pipelineSteps, PipelineStep{
			Name:       "三路 RRF 融合",
			Channel:    "rerank",
			HitCount:   retrievalMeta.FusedTotal,
			DurationMs: retrievalMeta.FusionMs,
			Detail:     fmt.Sprintf("向量 %d + 关键词 %d + 图谱 %d → 融合 %d", retrievalMeta.VectorHits, retrievalMeta.KeywordHits, retrievalMeta.GraphHits, retrievalMeta.FusedTotal),
		})
	} else if len(results) > 0 {
		pipelineSteps = append(pipelineSteps, PipelineStep{
			Name:       "检索",
			Channel:    "vector",
			HitCount:   len(results),
			DurationMs: retrieveMs,
		})
	}

	// Step 2: Get graph schema for context
	schema, err := p.neo4jClient.GetGraphSchema(ctx, projectID)
	if err != nil {
		slog.Warn("failed to get graph schema", "error", err)
		schema = ""
	}

	// Step 3: Assemble context
	contextStart := time.Now()
	contextStr, err := p.assembler.Assemble(ctx, projectID, results, schema)
	if err != nil {
		slog.Warn("context assembly failed", "error", err)
		contextStr = ""
	}
	pipelineSteps = append(pipelineSteps, PipelineStep{
		Name:       "代码上下文装配",
		Channel:    "context",
		HitCount:   len(results),
		DurationMs: time.Since(contextStart).Milliseconds(),
	})

	// Step 4: Generate answer with LLM
	llmStart := time.Now()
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
	pipelineSteps = append(pipelineSteps, PipelineStep{
		Name:       "LLM 生成",
		Channel:    "llm",
		DurationMs: time.Since(llmStart).Milliseconds(),
	})

	// Step 5: Extract answer and cypher
	cypher := extractCypherFromContent(completion.Content)
	answer := stripCypherBlock(completion.Content)

	// Build sources for response
	sources := make([]RetrievalSource, 0, len(results))
	for i := range results {
		r := results[i]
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

	// Build token usage from completion result
	var usage *TokenUsage
	if completion.Usage.TotalTokens > 0 {
		usage = &TokenUsage{
			PromptTokens:     completion.Usage.PromptTokens,
			CompletionTokens: completion.Usage.CompletionTokens,
			TotalTokens:      completion.Usage.TotalTokens,
		}
	}

	return &AnswerResult{
		Answer:  answer,
		Cypher:  cypher,
		Sources: sources,
		Pipeline: PipelineMetadata{
			Steps:   pipelineSteps,
			TotalMs: time.Since(pipelineStart).Milliseconds(),
			Usage:   usage,
		},
	}, nil
}

// AnswerResult contains the complete RAG pipeline output.
type AnswerResult struct {
	Answer   string
	Cypher   string
	Sources  []RetrievalSource
	Pipeline PipelineMetadata
}

// Retrieve runs the retrieval stage of the RAG pipeline and returns ranked results.
func (p *Pipeline) Retrieve(ctx context.Context, projectID, question string) ([]RetrievalResult, *RetrievalMetadata, error) {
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

// stripCypherBlock removes ```cypher ... ``` blocks from content so the answer text is clean.
func stripCypherBlock(content string) string {
	for {
		const marker = "```cypher"
		idx := strings.Index(content, marker)
		if idx < 0 {
			break
		}
		rest := content[idx+len(marker):]
		endIdx := strings.Index(rest, "```")
		if endIdx < 0 {
			break
		}
		content = content[:idx] + content[idx+len(marker)+endIdx+3:]
	}
	return strings.TrimSpace(content)
}
