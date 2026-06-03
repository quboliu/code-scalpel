package tools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

// HybridRetrieveTool exposes the legacy RAG path's three-way hybrid retrieval
// (vector semantic + fulltext keyword + graph neighbour expansion, fused via RRF)
// as a single unified-loop tool. It is a thin adapter: it does NOT re-implement any
// retrieval or fusion logic — it delegates straight to rag.HybridRetriever.Retrieve,
// the exact same call the legacy rag.Pipeline / agentQA path used. This restores the
// vector/semantic + RRF-fusion capability (降级审查 #1+#2) the unified QA loop lacked,
// at parity-or-stronger: the QA ReAct loop can now choose semantic retrieval mid-reason
// instead of being limited to cypher / name-fuzzy / hotspot tools.
//
// The concrete *rag.HybridRetrieveResult it returns rides StepCompleteData.Result so the
// QA side-panel builder maps the RetrievalMetadata into the pipeline "向量/关键词/图 检索"
// rows and the fused results into the sources panel (zero downgrade vs the legacy rag path).
type HybridRetrieveTool struct {
	Retriever *rag.HybridRetriever
}

func (t *HybridRetrieveTool) Name() string { return "hybrid_retrieve" }
func (t *HybridRetrieveTool) Description() string {
	return "三路混合检索：并发执行向量语义检索 + 全文关键词检索 + 图谱邻居扩展，再用 RRF 融合排序，返回最相关的代码实体。适合「找与某个概念/功能语义相关的代码」这类问题；当只需结构性精确查询时用 execute_cypher / search_entities 即可。向量检索在未配置 embedding 凭证时自动退化为关键词+图谱（不报错）。"
}
func (t *HybridRetrieveTool) IsReadOnly() bool             { return true }
func (t *HybridRetrieveTool) IsConcurrencySafe() bool      { return true }
func (t *HybridRetrieveTool) Category() agent.ToolCategory { return agent.ToolCategoryGraph }

func (t *HybridRetrieveTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "query", Type: "string", Required: true, Description: "自然语言检索意图（用于向量语义检索 + 关键词检索）"},
		{Name: "top_k", Type: "integer", Required: false, Description: "返回的融合结果数量，默认 10"},
	}
}

func (t *HybridRetrieveTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "query")
}

func (t *HybridRetrieveTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Retriever == nil {
		return nil, fmt.Errorf("hybrid_retrieve: retriever not configured")
	}
	topK := getInt(args, "top_k", 10)
	if topK <= 0 {
		topK = 10
	}
	results, meta, err := t.Retriever.Retrieve(ctx, getString(args, "project_id"), getString(args, "query"), topK)
	if err != nil {
		return nil, err
	}
	// Return the concrete typed result so the QA panel builder can type-switch on it
	// (sources + retrieval metrics). The JSON form (for the LLM + tool_result preview)
	// is derived from this same struct by the executor.
	return &rag.HybridRetrieveResult{Results: results, Meta: meta}, nil
}

// RegisterHybridRetrieveTool registers the hybrid_retrieve tool onto the registry,
// wired to the supplied HybridRetriever. The retriever is the SAME source-of-truth
// object the legacy QA path uses (built in router.go from neo4jClient + embProvider),
// so there is one retrieval implementation, not two. A nil retriever is a no-op (the
// tool is simply not registered); a retriever built with a nil/unavailable embedding
// provider is fine — Retrieve gracefully skips the vector leg (keyword + graph only).
func RegisterHybridRetrieveTool(r *agent.ToolRegistry, retriever *rag.HybridRetriever) {
	if retriever == nil {
		return
	}
	r.MustRegister(&HybridRetrieveTool{Retriever: retriever})
}
