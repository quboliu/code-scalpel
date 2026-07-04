package artifact

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const (
	WorkerLanguage = "generation"
	defaultLimit   = 500
)

var AllTracks = []models.ArtifactTrack{
	models.ArtifactTrackEnrich,
	models.ArtifactTrackLexicon,
	models.ArtifactTrackProfile,
	models.ArtifactTrackDiagram,
}

type DispatchResult struct {
	Runs       map[models.ArtifactTrack]models.ArtifactRun
	Dispatched map[models.ArtifactTrack]bool
}

type JobPayload struct {
	ArtifactRunID   uuid.UUID            `json:"artifact_run_id"`
	ProjectID       uuid.UUID            `json:"project_id"`
	AnalysisVersion string               `json:"analysis_version"`
	Track           models.ArtifactTrack `json:"track"`
}

type HandlerResult struct {
	Status           models.ArtifactRunStatus
	SpaceItemID      *uuid.UUID
	LexiconTermCount int
	Meta             map[string]any
}

type PublishedFile struct {
	ID       uuid.UUID
	Path     string
	MimeType string
	Size     int64
}

type SpacePublisher interface {
	PublishMarkdown(ctx context.Context, projectID uuid.UUID, filePath string, content string, metadata map[string]any) (PublishedFile, error)
	UploadFile(ctx context.Context, projectID uuid.UUID, filePath string, data []byte, mimeType string, metadata map[string]any) (PublishedFile, error)
}

type LexiconTermStore interface {
	ListAllTerms(ctx context.Context, projectID uuid.UUID, analysisVersion string) ([]models.LexiconTerm, error)
	ListAllTermsByKind(ctx context.Context, projectID uuid.UUID, analysisVersion string, entryKind string) ([]models.LexiconTerm, error)
}

type ProjectInfo struct {
	ID          uuid.UUID
	Name        string
	Description string
	Language    string
	SourceURL   string
}

type ProjectInfoLoader interface {
	LoadProjectInfo(ctx context.Context, projectID uuid.UUID) (ProjectInfo, error)
}

type ProjectStructurePath struct {
	Path string
	Kind string
}

type ProjectStructure struct {
	Paths     []ProjectStructurePath
	Truncated bool
}

type ProjectStructureLoader interface {
	LoadProjectStructure(ctx context.Context, projectID uuid.UUID) (ProjectStructure, error)
}

type ProjectEvidence struct {
	Packages          []PackageEvidence
	PackageRelations  []PackageRelationEvidence
	HotPackages       []HotspotEvidence
	HotFunctions      []HotspotEvidence
	CrossPackageCalls []PackageRelationEvidence
	// Coupling 与 Complexity 在 Profile Card 合一时并入证据包（task 202606121148），
	// 还原旧 Profile Card 的 get_coupling_report / get_complexity_report 信息量，
	// 让画像能写「模块耦合」与「复杂度 / 维护风险」两节而不丢功能。
	Coupling   []CouplingEvidence
	Complexity []ComplexityEvidence
	// KeyFlows：高扇出入口函数的调用链（task 202606220547 切片4），供确定性渲染关键流程图。
	KeyFlows []FlowEvidence
	// TypeRelations：参与 IMPLEMENTS/EMBEDS 结构关系的类型及其关系边（task 202606221050 BE1），
	// 供确定性渲染 UML 类图。无结构关系则为空（条件出节，不渲染类图节）。
	TypeRelations TypeRelationsEvidence
	// InterfaceBoundary：对外接口面（导出接口契约 + 导出入口函数，task 202606221050 BE4）。
	// 无导出符号则为空（条件出节）。
	InterfaceBoundary InterfaceBoundaryEvidence
	Summary           GraphEvidenceSummary
	Truncated         bool
}

// InterfaceSurfaceEvidence 是对外接口面里的一个符号（导出接口 / 导出入口函数）。
type InterfaceSurfaceEvidence struct {
	Name   string // 可读名（含包限定）
	Detail string // "N 方法"（接口）/ "扇出 N"（函数）
	File   string // file:line 起点（供 linkify）
}

// InterfaceBoundaryEvidence 是项目对外接口与边界的证据包（图谱真相：导出符号面）。
type InterfaceBoundaryEvidence struct {
	Interfaces []InterfaceSurfaceEvidence
	EntryFuncs []InterfaceSurfaceEvidence
}

// TypeMemberEvidence 是类图里的一个类型（struct/interface）及其受限方法清单。
// QN 是稳定身份（含包限定，消歧同名异包类型——codex review P2）；Name 仅作展示短名。
type TypeMemberEvidence struct {
	QN      string // 稳定身份（qualified_name，类图节点去重键）
	Name    string // 展示短名
	Kind    string // "struct" | "interface"
	Methods []string
}

// TypeRelationEdgeEvidence 是两个类型间的结构关系边（implements / embeds）。
// From/To 用 QN 身份（与 TypeMemberEvidence.QN 对齐），避免短名冲突导致连错类。
type TypeRelationEdgeEvidence struct {
	From string // 源类型 QN
	To   string // 目标类型 QN
	Kind string // "implements" | "embeds"
}

// TypeRelationsEvidence 是 UML 类图的证据包（确定性，来自图谱结构关系）。
type TypeRelationsEvidence struct {
	Types     []TypeMemberEvidence
	Relations []TypeRelationEdgeEvidence
}

// FlowEdgeEvidence 是关键流程调用链的一条边（caller -> callee，函数短名）。
type FlowEdgeEvidence struct {
	Caller string
	Callee string
	// Position 是该调用边的代表调用点 file:line（A7 后相对路径，可能为空），供流程图
	// 做可点击的 file:line 调用点注解（task 202606221050）。
	Position string
}

// FlowEvidence 是一条关键流程：以高扇出函数为入口的调用链边集。
type FlowEvidence struct {
	Root  string
	Edges []FlowEdgeEvidence
}

// CouplingEvidence 是单个包的耦合度量（afferent/efferent/instability）。
type CouplingEvidence struct {
	Package     string
	Afferent    int
	Efferent    int
	Instability float64
}

// ComplexityEvidence 是单个高复杂度函数的圈复杂度证据。
type ComplexityEvidence struct {
	Name       string
	File       string
	StartLine  int
	Complexity int
}

type GraphEvidenceSummary struct {
	Packages   int
	Functions  int
	Methods    int
	Calls      int
	References int
}

type PackageEvidence struct {
	Path          string
	Name          string
	FileCount     int
	TypeCount     int
	FunctionCount int
}

type PackageRelationEvidence struct {
	Source string
	Target string
	Count  int
	Kind   string
}

type HotspotEvidence struct {
	Name          string
	QualifiedName string
	File          string
	NodeType      string
	Count         int
	IncomingCalls int
	OutgoingCalls int
}

type ProjectEvidenceLoader interface {
	LoadProjectEvidence(ctx context.Context, projectID uuid.UUID) (ProjectEvidence, error)
}

// CodeContextProvider 按一组 seed 查询检索代表性源码并装配成可注入 prompt 的上下文串
// （含 file:line + 代码片段）。由 rag.HybridRetriever + rag.ContextAssembler 在 worker
// 接线实现（task 202606220439 profile 切片2：写作前读真实源码）。可选——nil 时 profile
// 退回纯图谱证据行为；检索为空或失败返回空串（fail-open，不阻断生成）。
type CodeContextProvider interface {
	RetrieveSourceContext(ctx context.Context, projectID string, queries []string) (string, error)
}

type ArtifactParadigm struct {
	ID      string
	Title   string
	Body    string
	Default bool
}

type ParadigmLoader interface {
	LoadWritingParadigm(ctx context.Context, projectID uuid.UUID, ref string) (ArtifactParadigm, error)
	LoadDiagramParadigm(ctx context.Context, projectID uuid.UUID, ref string, engine string) (ArtifactParadigm, error)
}

type TextGenerationProvider interface {
	Name() string
	Available() bool
	Complete(ctx context.Context, req TextGenerationRequest) (TextGenerationResult, error)
}

type TextGenerationRequest struct {
	Model        string
	SystemPrompt string
	UserPrompt   string
}

type TextGenerationResult struct {
	Content string
}

type DiagramAsset struct {
	ID      uuid.UUID
	Version uuid.UUID
	Name    string
	Engine  string
}

type DiagramPublisher interface {
	PublishDiagram(ctx context.Context, projectID uuid.UUID, name string, description string, engine string, source string, tags []string) (DiagramAsset, error)
}

type Handler interface {
	Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error)
}

type HandlerFunc func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error)

func (f HandlerFunc) Handle(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
	return f(ctx, run)
}

type DispatchNotifier interface {
	NotifyJobReady(ctx context.Context, language string)
}

func jobTypeForTrack(track models.ArtifactTrack) (models.JobType, error) {
	switch track {
	case models.ArtifactTrackEnrich:
		return models.JobTypeArtifactEnrich, nil
	case models.ArtifactTrackLexicon:
		return models.JobTypeArtifactLexicon, nil
	case models.ArtifactTrackProfile:
		return models.JobTypeArtifactProfile, nil
	case models.ArtifactTrackDiagram:
		return models.JobTypeArtifactDiagram, nil
	default:
		return "", fmt.Errorf("unknown artifact track %q", track)
	}
}

func trackForJobType(jobType models.JobType) (models.ArtifactTrack, error) {
	switch jobType {
	case models.JobTypeArtifactEnrich:
		return models.ArtifactTrackEnrich, nil
	case models.JobTypeArtifactLexicon:
		return models.ArtifactTrackLexicon, nil
	case models.JobTypeArtifactProfile:
		return models.ArtifactTrackProfile, nil
	case models.JobTypeArtifactDiagram:
		return models.ArtifactTrackDiagram, nil
	default:
		return "", fmt.Errorf("unsupported artifact job type %q", jobType)
	}
}

func marshalJSON(value any) (string, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

func truncateError(err error) string {
	if err == nil {
		return ""
	}
	msg := strings.TrimSpace(err.Error())
	if len([]rune(msg)) <= 1000 {
		return msg
	}
	runes := []rune(msg)
	return string(runes[:1000])
}

func utcNowPtr() *time.Time {
	now := time.Now().UTC()
	return &now
}

type EmbeddingGraph interface {
	EnsureVectorIndex(ctx context.Context, dimensions int) error
	ListEmbeddingCandidates(ctx context.Context, projectID string, afterID string, limit int) ([]EmbeddingCandidate, error)
	WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error
}

type EmbeddingCandidate struct {
	ID   string
	Text string
}

type EmbeddingProvider interface {
	Name() string
	Available() bool
	Embed(ctx context.Context, texts []string) ([][]float32, error)
	Dimensions() int
}

type LexiconEngine interface {
	Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error)
}

type LexiconBuildResult struct {
	TermCount              int
	CandidateCount         int
	BucketCount            int
	Provider               string
	DroppedTermCount       int
	DroppedTermReasons     map[string]int
	FallbackBucketCount    int
	FallbackTermCount      int
	FallbackReasons        map[string]int
	ConceptTermCount       int
	SymbolTermCount        int
	SymbolCandidateCount   int
	SymbolModuleCount      int
	SymbolFileCount        int
	SymbolTruncatedCount   int
	SymbolTruncationNotice string
}

type lexiconEngineFunc func(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error)

func (f lexiconEngineFunc) Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error) {
	return f(ctx, projectID, analysisVersion)
}

func AdaptGenerationEmbeddingProvider(provider generation.EmbeddingProvider) EmbeddingProvider {
	return provider
}

func ensureDB(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("artifact database is not configured")
	}
	return nil
}
