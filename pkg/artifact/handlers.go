package artifact

import (
	"context"
	"fmt"
	"log/slog"
	"path"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/lexicon"
)

type EnrichmentHandler struct {
	graph            EmbeddingGraph
	provider         EmbeddingProvider
	pageSize         int
	embedBatch       int
	maxCandidates    int
	deadlineHeadroom time.Duration
	semaphore        chan struct{}
}

const (
	defaultEnrichMaxCandidates    = 5000
	defaultEnrichDeadlineHeadroom = 15 * time.Second
)

func NewEnrichmentHandler(graph EmbeddingGraph, provider EmbeddingProvider, maxProviderConcurrency int) *EnrichmentHandler {
	if maxProviderConcurrency < 1 {
		maxProviderConcurrency = 1
	}
	return &EnrichmentHandler{
		graph:            graph,
		provider:         provider,
		pageSize:         defaultLimit,
		embedBatch:       100,
		maxCandidates:    defaultEnrichMaxCandidates,
		deadlineHeadroom: defaultEnrichDeadlineHeadroom,
		semaphore:        make(chan struct{}, maxProviderConcurrency),
	}
}

func (h *EnrichmentHandler) WithBudget(maxCandidates int, deadlineHeadroom time.Duration) *EnrichmentHandler {
	if h == nil {
		return h
	}
	if maxCandidates > 0 {
		h.maxCandidates = maxCandidates
	}
	if deadlineHeadroom > 0 {
		h.deadlineHeadroom = deadlineHeadroom
	}
	return h
}

func (h *EnrichmentHandler) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	if run.Status == models.ArtifactRunStatusSucceeded {
		return HandlerResult{Status: models.ArtifactRunStatusSkipped, Meta: map[string]any{"reason": "already_succeeded"}}, nil
	}
	if h == nil || h.graph == nil {
		return HandlerResult{}, fmt.Errorf("embedding graph is not configured")
	}
	if h.provider == nil || !h.provider.Available() {
		return HandlerResult{
			Status: models.ArtifactRunStatusSucceeded,
			Meta: map[string]any{
				"embedded_count":     0,
				"page_count":         0,
				"provider":           embeddingProviderName(h.provider),
				"provider_available": false,
				"partial":            true,
				"degraded":           true,
				"fidelity":           "deep_unavailable",
				"reason":             "embedding_provider_unavailable",
			},
		}, nil
	}
	if err := h.graph.EnsureVectorIndex(ctx, h.provider.Dimensions()); err != nil {
		return HandlerResult{}, fmt.Errorf("ensure vector index: %w", err)
	}

	projectID := run.ProjectID.String()
	afterID := ""
	total := 0
	pages := 0
	partialReason := ""
	for {
		if err := ctx.Err(); err != nil {
			return HandlerResult{}, err
		}
		if reason := h.enrichmentBudgetReason(ctx, total); reason != "" {
			partialReason = reason
			break
		}
		limit := h.pageSize
		if h.maxCandidates > 0 {
			remaining := h.maxCandidates - total
			if remaining <= 0 {
				partialReason = "candidate_budget_exhausted"
				break
			}
			if remaining < limit {
				limit = remaining
			}
		}
		candidates, err := h.graph.ListEmbeddingCandidates(ctx, projectID, afterID, limit)
		if err != nil {
			return HandlerResult{}, fmt.Errorf("list embedding candidates: %w", err)
		}
		if len(candidates) == 0 {
			break
		}
		pages++
		afterID = candidates[len(candidates)-1].ID
		for start := 0; start < len(candidates); start += h.embedBatch {
			if err := ctx.Err(); err != nil {
				return HandlerResult{}, err
			}
			if reason := h.enrichmentBudgetReason(ctx, total); reason != "" {
				partialReason = reason
				break
			}
			end := start + h.embedBatch
			if end > len(candidates) {
				end = len(candidates)
			}
			written, err := h.embedAndWrite(ctx, projectID, candidates[start:end])
			if err != nil {
				return HandlerResult{}, err
			}
			total += written
		}
		if partialReason != "" {
			break
		}
	}

	fidelity := "deep"
	degraded := false
	if partialReason != "" {
		fidelity = "deep_partial"
		degraded = true
	}
	return HandlerResult{
		Status: models.ArtifactRunStatusSucceeded,
		Meta: map[string]any{
			"embedded_count":    total,
			"page_count":        pages,
			"provider":          h.provider.Name(),
			"partial":           partialReason != "",
			"degraded":          degraded,
			"fidelity":          fidelity,
			"reason":            partialReason,
			"max_candidates":    h.maxCandidates,
			"deadline_headroom": h.deadlineHeadroom.String(),
		},
	}, nil
}

func (h *EnrichmentHandler) enrichmentBudgetReason(ctx context.Context, embedded int) string {
	if h == nil {
		return ""
	}
	if h.maxCandidates > 0 && embedded >= h.maxCandidates {
		return "candidate_budget_exhausted"
	}
	if h.deadlineHeadroom > 0 {
		if deadline, ok := ctx.Deadline(); ok && time.Until(deadline) <= h.deadlineHeadroom {
			return "deadline_headroom_exhausted"
		}
	}
	return ""
}

func embeddingProviderName(provider EmbeddingProvider) string {
	if provider == nil {
		return ""
	}
	return provider.Name()
}

func (h *EnrichmentHandler) embedAndWrite(ctx context.Context, projectID string, candidates []EmbeddingCandidate) (int, error) {
	if len(candidates) == 0 {
		return 0, nil
	}

	select {
	case h.semaphore <- struct{}{}:
		defer func() { <-h.semaphore }()
	case <-ctx.Done():
		return 0, ctx.Err()
	}

	texts := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		texts = append(texts, candidate.Text)
	}
	vectors, err := h.provider.Embed(ctx, texts)
	if err != nil {
		return 0, fmt.Errorf("embedding batch failed: %w", err)
	}
	if len(vectors) != len(candidates) {
		return 0, fmt.Errorf("embedding provider returned %d vectors for %d texts", len(vectors), len(candidates))
	}

	embeddings := make(map[string][]float32, len(candidates))
	for i, candidate := range candidates {
		if len(vectors[i]) == 0 {
			return 0, fmt.Errorf("embedding provider returned empty vector for entity %s", candidate.ID)
		}
		embeddings[candidate.ID] = vectors[i]
	}
	if err := h.graph.WriteEmbeddings(ctx, projectID, embeddings); err != nil {
		return 0, fmt.Errorf("write embeddings: %w", err)
	}
	return len(embeddings), nil
}

type LexiconHandler struct {
	engine    LexiconEngine
	store     LexiconTermStore
	publisher SpacePublisher
}

func NewLexiconHandler(engine LexiconEngine) *LexiconHandler {
	return &LexiconHandler{engine: engine}
}

func (h *LexiconHandler) WithExports(store LexiconTermStore, publisher SpacePublisher) *LexiconHandler {
	h.store = store
	h.publisher = publisher
	return h
}

func (h *LexiconHandler) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	if run.Status == models.ArtifactRunStatusSucceeded {
		return HandlerResult{Status: models.ArtifactRunStatusSkipped, Meta: map[string]any{"reason": "already_succeeded"}}, nil
	}
	if h == nil || h.engine == nil {
		return HandlerResult{}, fmt.Errorf("lexicon engine is not configured")
	}
	result, err := h.engine.Build(ctx, run.ProjectID, run.AnalysisVersion)
	if err != nil {
		return HandlerResult{}, err
	}
	if h.store == nil || h.publisher == nil {
		return HandlerResult{}, fmt.Errorf("lexicon export dependencies are not configured")
	}
	conceptTerms, err := h.store.ListAllTermsByKind(ctx, run.ProjectID, run.AnalysisVersion, models.LexiconEntryKindConcept)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("list concept lexicon terms for export: %w", err)
	}
	if len(conceptTerms) == 0 && result.ConceptTermCount > 0 {
		return HandlerResult{}, fmt.Errorf("lexicon export found no concept terms after build wrote %d", result.ConceptTermCount)
	}
	symbolTerms, err := h.store.ListAllTermsByKind(ctx, run.ProjectID, run.AnalysisVersion, models.LexiconEntryKindSymbol)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("list symbol lexicon terms for export: %w", err)
	}
	if len(symbolTerms) == 0 && result.SymbolTermCount > 0 {
		return HandlerResult{}, fmt.Errorf("lexicon export found no symbol terms after build wrote %d", result.SymbolTermCount)
	}
	md, err := lexicon.ExportMarkdown(conceptTerms)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("render lexicon markdown: %w", err)
	}
	csvBytes, err := lexicon.ExportCSV(conceptTerms)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("render lexicon csv: %w", err)
	}
	symbolsMD, err := lexicon.ExportSymbolsMarkdown(symbolTerms)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("render symbols markdown: %w", err)
	}
	symbolsCSV, err := lexicon.ExportSymbolsCSV(symbolTerms)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("render symbols csv: %w", err)
	}
	// task 202607050629: 产物路径平铺——不再按 <job UUID>/<kind> 嵌套目录，
	// canonical 干净名恒指最新版，重跑归档由 SpacePublisher 侧负责（.v<N> 后缀）。
	baseDir := "artifacts"
	mdFile, err := h.publisher.PublishMarkdown(ctx, run.ProjectID, path.Join(baseDir, "lexicon.md"), md, map[string]any{
		"artifact_run_id":  run.ID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"format":           "markdown",
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish lexicon.md: %w", err)
	}
	csvFile, err := h.publisher.UploadFile(ctx, run.ProjectID, path.Join(baseDir, "lexicon.csv"), csvBytes, "text/csv; charset=utf-8", map[string]any{
		"artifact_run_id":  run.ID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"format":           "csv",
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish lexicon.csv: %w", err)
	}
	symbolsMDFile, err := h.publisher.PublishMarkdown(ctx, run.ProjectID, path.Join(baseDir, "symbols.md"), symbolsMD, map[string]any{
		"artifact_run_id":  run.ID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"format":           "markdown",
		"entry_kind":       models.LexiconEntryKindSymbol,
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish symbols.md: %w", err)
	}
	symbolsCSVFile, err := h.publisher.UploadFile(ctx, run.ProjectID, path.Join(baseDir, "symbols.csv"), symbolsCSV, "text/csv; charset=utf-8", map[string]any{
		"artifact_run_id":  run.ID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"format":           "csv",
		"entry_kind":       models.LexiconEntryKindSymbol,
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish symbols.csv: %w", err)
	}
	if mdFile.ID == uuid.Nil || csvFile.ID == uuid.Nil || symbolsMDFile.ID == uuid.Nil || symbolsCSVFile.ID == uuid.Nil {
		return HandlerResult{}, fmt.Errorf("lexicon export did not return all Space file IDs")
	}
	return HandlerResult{
		Status:           models.ArtifactRunStatusSucceeded,
		SpaceItemID:      &mdFile.ID,
		LexiconTermCount: len(conceptTerms) + len(symbolTerms),
		Meta: map[string]any{
			"term_count":      len(conceptTerms) + len(symbolTerms),
			"concept_count":   len(conceptTerms),
			"symbol_count":    len(symbolTerms),
			"candidate_count": result.CandidateCount,
			"bucket_count":    result.BucketCount,
			"provider":        result.Provider,
			"symbol_glossary": map[string]any{
				"candidate_count":   result.SymbolCandidateCount,
				"module_count":      result.SymbolModuleCount,
				"file_count":        result.SymbolFileCount,
				"truncated_count":   result.SymbolTruncatedCount,
				"truncation_notice": result.SymbolTruncationNotice,
			},
			"lexicon_quality": map[string]any{
				"dropped_term_count":    result.DroppedTermCount,
				"dropped_term_reasons":  result.DroppedTermReasons,
				"fallback_bucket_count": result.FallbackBucketCount,
				"fallback_term_count":   result.FallbackTermCount,
				"fallback_reasons":      result.FallbackReasons,
			},
			"files": map[string]any{
				"markdown": map[string]any{
					"space_item_id": mdFile.ID.String(),
					"path":          mdFile.Path,
					"mime_type":     mdFile.MimeType,
					"size":          mdFile.Size,
				},
				"csv": map[string]any{
					"space_item_id": csvFile.ID.String(),
					"path":          csvFile.Path,
					"mime_type":     csvFile.MimeType,
					"size":          csvFile.Size,
				},
				"symbols_markdown": map[string]any{
					"space_item_id": symbolsMDFile.ID.String(),
					"path":          symbolsMDFile.Path,
					"mime_type":     symbolsMDFile.MimeType,
					"size":          symbolsMDFile.Size,
				},
				"symbols_csv": map[string]any{
					"space_item_id": symbolsCSVFile.ID.String(),
					"path":          symbolsCSVFile.Path,
					"mime_type":     symbolsCSVFile.MimeType,
					"size":          symbolsCSVFile.Size,
				},
			},
			"structured": map[string]any{
				"table": "lexicon_terms",
				"count": len(conceptTerms) + len(symbolTerms),
			},
		},
	}, nil
}

func StubHandler(track models.ArtifactTrack) Handler {
	return HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
		slog.Info("artifact track skipped by P1 stub",
			"track", track,
			"project_id", run.ProjectID,
			"analysis_version", run.AnalysisVersion)
		return HandlerResult{
			Status: models.ArtifactRunStatusSkipped,
			Meta: map[string]any{
				"reason":     "p1_stub",
				"track":      string(track),
				"skipped_at": time.Now().UTC().Format(time.RFC3339Nano),
			},
		}, nil
	})
}

// ProfileHandler 生成「项目画像」文档（原 readme 轨更名，task 202606121148）。
// 与 Profile Card 合一：两段式（确定性图谱证据 → 范式注入 → LLM 生成），零证据
// fail-closed；产物即概览页 Profile 视图的内容本体。
type ProfileHandler struct {
	projects    ProjectInfoLoader
	structure   ProjectStructureLoader
	evidence    ProjectEvidenceLoader
	paradigms   ParadigmLoader
	provider    TextGenerationProvider
	model       string
	publisher   SpacePublisher
	codeContext CodeContextProvider
}

func NewProfileHandler(projects ProjectInfoLoader, provider TextGenerationProvider, model string, publisher SpacePublisher) *ProfileHandler {
	return &ProfileHandler{projects: projects, provider: provider, model: model, publisher: publisher}
}

func (h *ProfileHandler) WithProjectStructure(loader ProjectStructureLoader) *ProfileHandler {
	h.structure = loader
	return h
}

func (h *ProfileHandler) WithProjectEvidence(loader ProjectEvidenceLoader) *ProfileHandler {
	h.evidence = loader
	return h
}

func (h *ProfileHandler) WithParadigmLoader(loader ParadigmLoader) *ProfileHandler {
	h.paradigms = loader
	return h
}

// WithCodeContext 接入代码检索（切片2）：写作前据图谱证据派生 seed 查询拉真实源码进 prompt。
func (h *ProfileHandler) WithCodeContext(provider CodeContextProvider) *ProfileHandler {
	h.codeContext = provider
	return h
}

func (h *ProfileHandler) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	if run.Status == models.ArtifactRunStatusSucceeded {
		return HandlerResult{Status: models.ArtifactRunStatusSkipped, Meta: map[string]any{"reason": "already_succeeded"}}, nil
	}
	if h == nil || h.projects == nil || h.publisher == nil {
		return HandlerResult{}, fmt.Errorf("profile artifact dependencies are not configured")
	}
	if h.provider == nil || !h.provider.Available() {
		return HandlerResult{}, fmt.Errorf("profile generation provider is not configured")
	}
	project, err := h.projects.LoadProjectInfo(ctx, run.ProjectID)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("load project info: %w", err)
	}
	evidence, err := h.loadEvidence(ctx, run.ProjectID)
	if err != nil {
		return HandlerResult{}, err
	}
	if err := ensureProjectEvidence(evidence, run.Track); err != nil {
		return HandlerResult{}, err
	}
	paradigm, err := loadProfileParadigm(ctx, h.paradigms, run)
	if err != nil {
		return HandlerResult{}, err
	}
	// 切片2（task 202606220439）：检索代表性真实源码（fail-open）。切片1（task 202606220244）：
	// 图谱确定性架构图。二者作为分章节 composer 的一等输入（架构图按节确定性附图、源码路由到深入节）。
	sourceContext, srcMeta := h.retrieveSourceContext(ctx, run.ProjectID, evidence)
	archDiagram := ""
	archDiagramMeta := map[string]any{"injected": false}
	if diagram, ok := buildPackageGraphMermaid(evidence, defaultMermaidOptions()); ok {
		archDiagram = diagram.Block
		archDiagramMeta = map[string]any{
			"injected":   true,
			"node_count": diagram.NodeCount,
			"edge_count": diagram.EdgeCount,
			"truncated":  diagram.Truncated,
			"source":     "knowledge_graph_deterministic",
		}
	}
	// 切片4（task 202606220547）→ BE3（task 202606221050）：多条关键流程调用链图（去星形 + 多流程 +
	// 调用点 file:line 注解，确定性渲染）。最多 3 条真多层链路。
	flowDiagram := ""
	flowDiagramMeta := map[string]any{"injected": false}
	if block, metas := renderKeyFlowDiagrams(evidence.KeyFlows, 3); block != "" {
		flowDiagram = block
		flowDiagramMeta = map[string]any{
			"injected": true,
			"count":    len(metas),
			"flows":    metas,
			"source":   "knowledge_graph_deterministic",
		}
	}
	// BE1（task 202606221050）：UML 类图（类型 IMPLEMENTS/EMBEDS 关系与方法契约，确定性渲染）。
	classDiagram := ""
	classDiagramMeta := map[string]any{"injected": false}
	if d, ok := buildClassDiagramMermaid(evidence.TypeRelations, defaultMermaidOptions()); ok {
		classDiagram = d.Block
		classDiagramMeta = map[string]any{
			"injected":   true,
			"node_count": d.NodeCount,
			"edge_count": d.EdgeCount,
			"truncated":  d.Truncated,
			"source":     "knowledge_graph_deterministic",
		}
	}
	// 切片3（task 202606220519）：分章节聚焦生成 + 确定性装配（替代单轮大 prompt）。
	content, genMeta, err := newProfileComposer(h.provider, h.model).Compose(ctx, profileInput{
		project:         project,
		analysisVersion: run.AnalysisVersion,
		evidence:        evidence,
		paradigm:        paradigm,
		sourceContext:   sourceContext,
		archDiagram:     archDiagram,
		flowDiagram:     flowDiagram,
		classDiagram:    classDiagram,
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("compose profile: %w", err)
	}
	file, err := h.publisher.PublishMarkdown(ctx, run.ProjectID, path.Join("artifacts", "project-profile.md"), content, map[string]any{
		"artifact_run_id":  run.ID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"generator":        h.provider.Name(),
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish project profile: %w", err)
	}
	if file.ID == uuid.Nil {
		return HandlerResult{}, fmt.Errorf("profile export did not return Space file ID")
	}
	return HandlerResult{
		Status:      models.ArtifactRunStatusSucceeded,
		SpaceItemID: &file.ID,
		Meta: map[string]any{
			"title":                "项目画像",
			"provider":             h.provider.Name(),
			"model":                h.model,
			"word_hint":            len([]rune(content)),
			"evidence":             evidenceMeta(evidence),
			"paradigm":             paradigmMeta(paradigm),
			"architecture_diagram": archDiagramMeta,
			"flow_diagram":         flowDiagramMeta,
			"class_diagram":        classDiagramMeta,
			"code_context":         srcMeta,
			"generation":           genMeta,
			"files": map[string]any{
				"markdown": map[string]any{
					"space_item_id": file.ID.String(),
					"path":          file.Path,
					"mime_type":     file.MimeType,
					"size":          file.Size,
				},
			},
			"structured": map[string]any{
				"kind":  "project_profile",
				"title": "项目画像",
			},
		},
	}, nil
}

func (h *ProfileHandler) loadEvidence(ctx context.Context, projectID uuid.UUID) (ProjectEvidence, error) {
	if h.evidence != nil {
		evidence, err := h.evidence.LoadProjectEvidence(ctx, projectID)
		if err != nil {
			return ProjectEvidence{}, fmt.Errorf("load project evidence: %w", err)
		}
		return evidence, nil
	}
	if h.structure != nil {
		structure, err := h.structure.LoadProjectStructure(ctx, projectID)
		if err != nil {
			return ProjectEvidence{}, fmt.Errorf("load project structure: %w", err)
		}
		return evidenceFromStructure(structure), nil
	}
	return ProjectEvidence{}, fmt.Errorf("profile project evidence loader is not configured")
}

// retrieveSourceContext 据图谱证据派生 seed 查询，经 CodeContextProvider 拉真实源码上下文。
// fail-open：未配置/无查询/出错均返回空串（不阻断生成），meta 记录命中情况。
func (h *ProfileHandler) retrieveSourceContext(ctx context.Context, projectID uuid.UUID, evidence ProjectEvidence) (string, map[string]any) {
	meta := map[string]any{"enabled": h.codeContext != nil}
	if h.codeContext == nil {
		return "", meta
	}
	queries := buildSeedQueries(evidence)
	meta["seed_query_count"] = len(queries)
	if len(queries) == 0 {
		return "", meta
	}
	sourceContext, err := h.codeContext.RetrieveSourceContext(ctx, projectID.String(), queries)
	if err != nil {
		meta["error"] = truncateError(err)
		return "", meta
	}
	sourceContext = strings.TrimSpace(sourceContext)
	meta["retrieved"] = sourceContext != ""
	meta["chars"] = len([]rune(sourceContext))
	return sourceContext, meta
}

// buildSeedQueries 从图谱证据取项目最中心的符号名作为检索 seed：
// top 热点函数 + top 热点包 + top 高复杂度函数，去重。这些是最该被真实源码佐证的部位。
func buildSeedQueries(e ProjectEvidence) []string {
	seen := map[string]bool{}
	var qs []string
	add := func(s string) {
		s = strings.TrimSpace(s)
		if s == "" || seen[s] {
			return
		}
		seen[s] = true
		qs = append(qs, s)
	}
	for i, f := range e.HotFunctions {
		if i >= 4 {
			break
		}
		if name := strings.TrimSpace(f.Name); name != "" {
			add(name)
		} else {
			add(f.QualifiedName)
		}
	}
	for i, p := range e.HotPackages {
		if i >= 3 {
			break
		}
		add(p.Name)
	}
	for i, c := range e.Complexity {
		if i >= 2 {
			break
		}
		add(c.Name)
	}
	return qs
}

func formatProjectStructure(structure ProjectStructure) string {
	if len(structure.Paths) == 0 {
		return "- 未在当前结构中确认"
	}
	paths := append([]ProjectStructurePath(nil), structure.Paths...)
	sort.SliceStable(paths, func(i, j int) bool {
		if paths[i].Path != paths[j].Path {
			return paths[i].Path < paths[j].Path
		}
		return paths[i].Kind < paths[j].Kind
	})
	const limit = 80
	if len(paths) > limit {
		paths = paths[:limit]
		structure.Truncated = true
	}
	var b strings.Builder
	for _, item := range paths {
		itemPath := strings.TrimSpace(item.Path)
		if itemPath == "" {
			continue
		}
		kind := strings.TrimSpace(item.Kind)
		if kind == "" {
			kind = "path"
		}
		fmt.Fprintf(&b, "- %s (%s)\n", itemPath, kind)
	}
	if structure.Truncated {
		b.WriteString("- ...（结构列表已截断）\n")
	}
	out := strings.TrimSpace(b.String())
	if out == "" {
		return "- 未在当前结构中确认"
	}
	return out
}

type DiagramHandler struct {
	projects  ProjectInfoLoader
	evidence  ProjectEvidenceLoader
	paradigms ParadigmLoader
	provider  TextGenerationProvider
	model     string
	publisher SpacePublisher
	diagrams  DiagramPublisher
}

func NewDiagramHandler(projects ProjectInfoLoader, provider TextGenerationProvider, model string, publisher SpacePublisher, diagrams DiagramPublisher) *DiagramHandler {
	return &DiagramHandler{projects: projects, provider: provider, model: model, publisher: publisher, diagrams: diagrams}
}

func (h *DiagramHandler) WithProjectEvidence(loader ProjectEvidenceLoader) *DiagramHandler {
	h.evidence = loader
	return h
}

func (h *DiagramHandler) WithParadigmLoader(loader ParadigmLoader) *DiagramHandler {
	h.paradigms = loader
	return h
}

func (h *DiagramHandler) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	if run.Status == models.ArtifactRunStatusSucceeded {
		return HandlerResult{Status: models.ArtifactRunStatusSkipped, Meta: map[string]any{"reason": "already_succeeded"}}, nil
	}
	if h == nil || h.projects == nil || h.publisher == nil || h.diagrams == nil {
		return HandlerResult{}, fmt.Errorf("diagram artifact dependencies are not configured")
	}
	if h.provider == nil || !h.provider.Available() {
		return HandlerResult{}, fmt.Errorf("diagram generation provider is not configured")
	}
	project, err := h.projects.LoadProjectInfo(ctx, run.ProjectID)
	if err != nil {
		return HandlerResult{}, fmt.Errorf("load project info: %w", err)
	}
	evidence, err := h.loadEvidence(ctx, run.ProjectID)
	if err != nil {
		return HandlerResult{}, err
	}
	if err := ensureProjectEvidence(evidence, run.Track); err != nil {
		return HandlerResult{}, err
	}
	const engine = "mermaid"
	paradigm, err := loadDiagramParadigm(ctx, h.paradigms, run, engine)
	if err != nil {
		return HandlerResult{}, err
	}
	result, err := h.provider.Complete(ctx, TextGenerationRequest{
		Model:        h.model,
		SystemPrompt: "你是 Code Scalpel 的 Draw Agent。只输出 mermaid flowchart 源码，使用项目事实能支持的高层架构，不编造具体调用关系。",
		UserPrompt:   buildDiagramPrompt(project, run.AnalysisVersion, evidence, paradigm),
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("generate diagram artifact: %w", err)
	}
	if strings.TrimSpace(result.Content) == "" {
		return HandlerResult{}, fmt.Errorf("diagram generation returned empty content")
	}
	source := normalizeMermaidSource(result.Content, project.Name)
	asset, err := h.diagrams.PublishDiagram(ctx, run.ProjectID, "架构总览图", "M2 artifact diagram track 自动生成", "mermaid", source, []string{"artifact", "architecture"})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish diagram asset: %w", err)
	}
	file, err := h.publisher.UploadFile(ctx, run.ProjectID, path.Join("artifacts", "architecture-overview.mmd"), []byte(source), "text/vnd.mermaid; charset=utf-8", map[string]any{
		"artifact_run_id":  run.ID.String(),
		"analysis_version": run.AnalysisVersion,
		"track":            string(run.Track),
		"diagram_set_id":   asset.ID.String(),
	})
	if err != nil {
		return HandlerResult{}, fmt.Errorf("publish diagram source file: %w", err)
	}
	if asset.ID == uuid.Nil || asset.Version == uuid.Nil || file.ID == uuid.Nil {
		return HandlerResult{}, fmt.Errorf("diagram export did not return required asset and Space IDs")
	}
	return HandlerResult{
		Status:      models.ArtifactRunStatusSucceeded,
		SpaceItemID: &file.ID,
		Meta: map[string]any{
			"provider": h.provider.Name(),
			"model":    h.model,
			"evidence": evidenceMeta(evidence),
			"paradigm": paradigmMeta(paradigm),
			"harness": map[string]any{
				"mode":   "direct_completion",
				"reason": "artifact diagram is a single-shot background generation fed by deterministic evidence",
			},
			"diagram": map[string]any{
				"diagram_set_id":         asset.ID.String(),
				"diagram_set_version_id": asset.Version.String(),
				"name":                   asset.Name,
				"engine":                 asset.Engine,
			},
			"files": map[string]any{
				"source": map[string]any{
					"space_item_id": file.ID.String(),
					"path":          file.Path,
					"mime_type":     file.MimeType,
					"size":          file.Size,
				},
			},
			"structured": map[string]any{
				"table":          "diagram_sets",
				"diagram_set_id": asset.ID.String(),
			},
		},
	}, nil
}

func (h *DiagramHandler) loadEvidence(ctx context.Context, projectID uuid.UUID) (ProjectEvidence, error) {
	if h.evidence == nil {
		return ProjectEvidence{}, fmt.Errorf("diagram project evidence loader is not configured")
	}
	evidence, err := h.evidence.LoadProjectEvidence(ctx, projectID)
	if err != nil {
		return ProjectEvidence{}, fmt.Errorf("load project evidence: %w", err)
	}
	return evidence, nil
}

func buildDiagramPrompt(project ProjectInfo, analysisVersion string, evidence ProjectEvidence, paradigm ArtifactParadigm) string {
	return fmt.Sprintf(`为以下代码项目生成一张架构总览图，使用 mermaid flowchart TD。

项目名称：%s
项目描述：%s
主要语言：%s
来源：%s
分析版本：%s

确定性图谱证据：
%s

图示范式：
%s

约束：
- 只输出 Mermaid flowchart 源码，不要解释文字。
- 只允许画证据中出现的包、模块和关系；不要编造服务、数据库、消息队列、外部系统或调用方向。
- 证据不足时用“未确认”节点表达缺口，不要补全不存在的关系。
- 范式只决定图的组织方式和表达风格，不得覆盖事实证据。`,
		project.Name, project.Description, project.Language, project.SourceURL, analysisVersion, formatProjectEvidence(evidence), strings.TrimSpace(paradigm.Body))
}

var mermaidFencePattern = regexp.MustCompile("(?is)```(?:mermaid)?\\s*(.*?)```")

func normalizeMermaidSource(content string, projectName string) string {
	content = strings.TrimSpace(content)
	if match := mermaidFencePattern.FindStringSubmatch(content); len(match) == 2 {
		content = strings.TrimSpace(match[1])
	}
	if content == "" {
		content = fmt.Sprintf("flowchart TD\n  A[%q] --> B[模块视图]\n  B --> C[代码阅读]\n", projectName)
	}
	if !strings.HasPrefix(strings.ToLower(strings.TrimSpace(content)), "flowchart") && !strings.HasPrefix(strings.ToLower(strings.TrimSpace(content)), "graph") {
		content = "flowchart TD\n" + content
	}
	return content
}

func UnavailableLexiconEngine(reason string) LexiconEngine {
	return lexiconEngineFunc(func(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error) {
		return LexiconBuildResult{}, fmt.Errorf("lexicon engine unavailable: %s", reason)
	})
}
