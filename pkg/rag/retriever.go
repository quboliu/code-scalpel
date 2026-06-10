package rag

import (
	"context"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// QueryAnalysis contains signals extracted from the user question.
type QueryAnalysis struct {
	OriginalQuery string
	Symbols       []string // 提取的代码标识符
	Keywords      string   // 用于全文检索的关键词串
	IsStructural  bool     // 是否为结构性查询（调用链、依赖等）
}

var (
	// 驼峰命名: getUserById, CreateUser
	reCamelCase = regexp.MustCompile(`[A-Z][a-z]+(?:[A-Z][a-z]+)+`)
	// 下划线命名: get_user_by_id
	reSnakeCase = regexp.MustCompile(`[a-z]+(?:_[a-z]+)+`)
	// 点号路径: pkg.handler.CreateUser
	reDotPath = regexp.MustCompile(`[\w]+(?:\.[\w]+)+`)
	// 反引号包裹: `funcName`
	reBacktick = regexp.MustCompile("`([\\w.]+)`")
	// 结构性查询关键词
	reStructural = regexp.MustCompile(`(?i)(调用链|依赖|引用|caller|callee|depend|import|inherit|implement)`)
)

// analyzeQuery extracts code identifiers and signals from a user question.
func analyzeQuery(query string) QueryAnalysis {
	qa := QueryAnalysis{OriginalQuery: query}

	seen := make(map[string]bool)
	addSymbol := func(s string) {
		if !seen[s] {
			seen[s] = true
			qa.Symbols = append(qa.Symbols, s)
		}
	}

	// 反引号包裹的标识符优先
	for _, m := range reBacktick.FindAllStringSubmatch(query, -1) {
		if len(m) > 1 {
			addSymbol(m[1])
		}
	}
	for _, m := range reCamelCase.FindAllString(query, -1) {
		addSymbol(m)
	}
	for _, m := range reSnakeCase.FindAllString(query, -1) {
		addSymbol(m)
	}
	for _, m := range reDotPath.FindAllString(query, -1) {
		addSymbol(m)
	}

	// 构建全文检索关键词：符号 + 原始问题
	if len(qa.Symbols) > 0 {
		qa.Keywords = strings.Join(qa.Symbols, " ")
	} else {
		qa.Keywords = query
	}

	qa.IsStructural = reStructural.MatchString(query)

	return qa
}

// RetrievalMetadata contains observability data for the retrieval stage.
type RetrievalMetadata struct {
	VectorHits  int   `json:"vector_hits"`
	KeywordHits int   `json:"keyword_hits"`
	GraphHits   int   `json:"graph_hits"`
	FusedTotal  int   `json:"fused_total"`
	VectorMs    int64 `json:"vector_ms"`
	KeywordMs   int64 `json:"keyword_ms"`
	GraphMs     int64 `json:"graph_ms"`
	FusionMs    int64 `json:"fusion_ms"`
}

// HybridRetrieveResult is the concrete result a single hybrid-retrieve call returns:
// the fused ranked entities plus the three-way retrieval metadata (vector / keyword /
// graph hit counts + timings + RRF fusion stats). It is the typed value the
// hybrid_retrieve agent tool surfaces on the loop's StepCompleteData.Result so the QA
// side-panel builder can map Meta into the pipeline "vector / keyword / graph 检索"
// rows and Results into the sources panel — exact parity with the legacy rag.Pipeline.
type HybridRetrieveResult struct {
	Results []RetrievalResult  `json:"results"`
	Meta    *RetrievalMetadata `json:"meta"`
}

// HybridRetriever combines graph-based, vector-based, and keyword-based retrieval.
// It depends on the query.SearchReader seam (not a concrete Neo4j client), so its
// three-way fusion is unit-testable with an in-memory adapter — task
// 202606081408-graph-query-snapshot-module slice S-1.
type HybridRetriever struct {
	graph             query.SearchReader
	embeddingProvider generation.EmbeddingProvider
}

// NewHybridRetriever creates a retriever that combines graph, vector, and keyword
// search over the given SearchReader seam. Production passes a Neo4j-backed adapter
// (neo4jstore.NewSearchAdapter); tests pass an in-memory fake (memstore.SearchFake).
func NewHybridRetriever(graph query.SearchReader, embeddingProvider generation.EmbeddingProvider) *HybridRetriever {
	return &HybridRetriever{
		graph:             graph,
		embeddingProvider: embeddingProvider,
	}
}

// Retrieve performs three-way hybrid retrieval: vector + keyword + graph neighbor expansion.
func (r *HybridRetriever) Retrieve(ctx context.Context, projectID, query string, topK int) ([]RetrievalResult, *RetrievalMetadata, error) {
	meta := &RetrievalMetadata{}
	qa := analyzeQuery(query)

	var vectorResults []RetrievalResult
	var keywordResults []RetrievalResult
	var graphResults []RetrievalResult

	var wg sync.WaitGroup
	var mu sync.Mutex

	// 并发路径1: 向量检索
	wg.Add(1)
	go func() {
		defer wg.Done()
		if r.embeddingProvider == nil || !r.embeddingProvider.Available() {
			return
		}
		start := time.Now()
		embeddings, err := r.embeddingProvider.Embed(ctx, []string{query})
		if err != nil {
			slog.Warn("embedding generation failed", "error", err)
			return
		}
		if len(embeddings) == 0 {
			return
		}
		vsResults, err := r.graph.VectorSearch(ctx, projectID, embeddings[0], topK)
		if err != nil {
			slog.Warn("vector search failed", "error", err)
			return
		}
		mu.Lock()
		for _, vr := range vsResults {
			vectorResults = append(vectorResults, RetrievalResult{
				EntityID:      vr.EntityID,
				Name:          vr.Name,
				QualifiedName: vr.QualifiedName,
				EntityType:    vr.EntityType,
				File:          vr.File,
				StartLine:     vr.StartLine,
				EndLine:       vr.EndLine,
				Score:         vr.Score,
				Source:        "vector",
				Signature:     vr.Signature,
			})
		}
		meta.VectorHits = len(vsResults)
		meta.VectorMs = time.Since(start).Milliseconds()
		mu.Unlock()
	}()

	// 并发路径2: 全文关键词检索
	wg.Add(1)
	go func() {
		defer wg.Done()
		start := time.Now()
		ftResults, err := r.graph.FulltextSearch(ctx, projectID, qa.Keywords, topK)
		if err != nil {
			slog.Warn("fulltext search failed", "error", err)
			return
		}
		mu.Lock()
		for _, fr := range ftResults {
			keywordResults = append(keywordResults, RetrievalResult{
				EntityID:      fr.EntityID,
				Name:          fr.Name,
				QualifiedName: fr.QualifiedName,
				EntityType:    fr.EntityType,
				File:          fr.File,
				StartLine:     fr.StartLine,
				EndLine:       fr.EndLine,
				Score:         fr.Score,
				Source:        "keyword",
				Signature:     fr.Signature,
			})
		}
		meta.KeywordHits = len(ftResults)
		meta.KeywordMs = time.Since(start).Milliseconds()
		mu.Unlock()
	}()

	wg.Wait()

	// 路径3: 图谱邻居扩展（依赖向量结果）
	graphStart := time.Now()
	if len(vectorResults) > 0 {
		topEntityIDs := make([]string, 0, min(5, len(vectorResults)))
		for i := 0; i < len(vectorResults) && i < 5; i++ {
			topEntityIDs = append(topEntityIDs, vectorResults[i].EntityID)
		}

		neighbors, err := r.graph.Neighbors(ctx, projectID, topEntityIDs)
		if err != nil {
			slog.Warn("neighbor expansion failed", "error", err)
		} else {
			seen := make(map[string]bool)
			for i := range vectorResults {
				seen[vectorResults[i].EntityID] = true
			}
			for i := range keywordResults {
				seen[keywordResults[i].EntityID] = true
			}

			for sourceID, neighborIDs := range neighbors {
				for _, nid := range neighborIDs {
					if seen[nid] {
						continue
					}
					seen[nid] = true
					graphResults = append(graphResults, RetrievalResult{
						EntityID:      nid,
						Source:        "graph",
						GraphDistance: 1,
						Score:         0.5,
						Relations:     fmt.Sprintf("neighbor of %s", sourceID),
					})
				}
			}
		}
	}
	meta.GraphHits = len(graphResults)
	meta.GraphMs = time.Since(graphStart).Milliseconds()

	// 三路 RRF 融合
	fusionStart := time.Now()
	fused := RRFFuse3(vectorResults, keywordResults, graphResults)
	meta.FusionMs = time.Since(fusionStart).Milliseconds()

	if len(fused) > topK {
		fused = fused[:topK]
	}
	meta.FusedTotal = len(fused)

	return fused, meta, nil
}
