package paradigm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const draftSourceMaxRunes = 32000

var (
	ErrDraftLLMUnavailable = errors.New("paradigm draft LLM provider is not configured")
	ErrDraftLLMFailed      = errors.New("paradigm draft LLM call failed")
	ErrInvalidDraftOutput  = errors.New("paradigm draft returned invalid output")
)

type draftConfig struct {
	provider generationruntime.CompletionProvider
	model    string
}

// WithCompletionProvider wires the runtime-resolved provider without storing
// credentials in this domain. Dynamic providers safely report Available=false.
func (s *Service) WithCompletionProvider(provider generationruntime.CompletionProvider, model string) *Service {
	s.provider = provider
	s.model = strings.TrimSpace(model)
	return s
}

type draftOutput struct {
	Title         string `json:"title"`
	Summary       string `json:"summary"`
	BodyMarkdown  string `json:"body_markdown"`
	Applicability string `json:"applicability"`
}

// CreateDraft produces a user-editable draft from owned assets and/or intent.
// It intentionally parses the entire model response before returning anything
// so malformed output can never appear as a partial client-side draft.
func (s *Service) CreateDraft(ctx context.Context, userID uuid.UUID, req CreateParadigmDraftRequest) (*ParadigmDraftResponse, error) {
	if !req.TargetKind.Valid() {
		return nil, fmt.Errorf("%w: invalid target_kind %q", ErrInvalidRequest, req.TargetKind)
	}
	intent := strings.TrimSpace(req.Intent)
	if len(req.SourceAssetRefs) == 0 && intent == "" {
		return nil, fmt.Errorf("%w: source_asset_refs or intent is required", ErrInvalidRequest)
	}

	sources, err := s.loadDraftSources(ctx, userID, req.SourceAssetRefs)
	if err != nil {
		return nil, err
	}
	engine, err := draftEngine(req.TargetKind, req.Engine, sources)
	if err != nil {
		return nil, err
	}
	output, err := s.completeDraft(ctx, req.TargetKind, draftSystemPrompt(req.TargetKind, engine, false), draftUserPrompt(req.TargetKind, intent, sources))
	if err != nil {
		return nil, err
	}
	return &ParadigmDraftResponse{
		Title: output.Title, Summary: output.Summary, BodyMarkdown: output.BodyMarkdown,
		Applicability: output.Applicability, Engine: engine,
	}, nil
}

// CreateFusionDraft merges owned paradigms in memory. Its inherited links are
// a set union projected without link IDs/origins; the save request owns the
// final inclusion decision and labels retained links fusion-inherit.
func (s *Service) CreateFusionDraft(ctx context.Context, userID uuid.UUID, req CreateFusionDraftRequest) (*FusionParadigmDraftResponse, error) {
	if len(req.ParadigmIDs) < 2 {
		return nil, fmt.Errorf("%w: at least two paradigm_ids are required", ErrInvalidRequest)
	}
	seen := make(map[uuid.UUID]struct{}, len(req.ParadigmIDs))
	rows := make([]*models.Paradigm, 0, len(req.ParadigmIDs))
	for i, rawID := range req.ParadigmIDs {
		id, err := uuid.Parse(strings.TrimSpace(rawID))
		if err != nil {
			return nil, fmt.Errorf("%w: paradigm_ids[%d] must be a UUID", ErrInvalidRequest, i)
		}
		if _, duplicate := seen[id]; duplicate {
			continue
		}
		seen[id] = struct{}{}
		row, err := findOwnedParadigm(ctx, s.repo, userID, id, false)
		if err != nil {
			return nil, err
		}
		rows = append(rows, row)
	}
	if len(rows) < 2 {
		return nil, fmt.Errorf("%w: at least two distinct paradigm_ids are required", ErrInvalidRequest)
	}
	targetKind := rows[0].TargetKind
	for _, row := range rows[1:] {
		if row.TargetKind != targetKind {
			return nil, fmt.Errorf("%w: all source paradigms must have the same target_kind", ErrInvalidRequest)
		}
	}

	engine := cloneString(rows[0].Engine)
	if targetKind == models.ParadigmTargetKindDiagram && (engine == nil || strings.TrimSpace(*engine) == "") {
		return nil, fmt.Errorf("%w: source diagram paradigm has no engine", ErrInvalidRequest)
	}
	links, err := s.inheritedLinks(ctx, rows)
	if err != nil {
		return nil, err
	}
	output, err := s.completeDraft(ctx, targetKind, draftSystemPrompt(targetKind, engine, true), fusionUserPrompt(rows))
	if err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(rows))
	for _, row := range rows {
		ids = append(ids, row.ID.String())
	}
	return &FusionParadigmDraftResponse{
		ParadigmDraftResponse: ParadigmDraftResponse{
			Title: output.Title, Summary: output.Summary, BodyMarkdown: output.BodyMarkdown,
			Applicability: output.Applicability, Engine: engine,
		},
		SourceParadigmIDs: ids, InheritedAssetLinks: links,
	}, nil
}

func (s *Service) loadDraftSources(ctx context.Context, userID uuid.UUID, refs []DraftAssetReference) ([]DraftAssetSource, error) {
	seen := make(map[string]struct{}, len(refs))
	sources := make([]DraftAssetSource, 0, len(refs))
	for i, ref := range refs {
		if !ref.AssetKind.Valid() {
			return nil, fmt.Errorf("%w: source_asset_refs[%d].asset_kind is invalid", ErrInvalidRequest, i)
		}
		id, err := uuid.Parse(strings.TrimSpace(ref.ID))
		if err != nil {
			return nil, fmt.Errorf("%w: source_asset_refs[%d].id must be a UUID", ErrInvalidRequest, i)
		}
		key := string(ref.AssetKind) + ":" + id.String()
		if _, duplicate := seen[key]; duplicate {
			continue
		}
		seen[key] = struct{}{}
		source, err := s.repo.LoadOwnedDraftAsset(ctx, userID, ref.AssetKind, id)
		if errors.Is(err, ErrAssetNotFound) {
			return nil, ErrAssetNotFound
		}
		if err != nil {
			return nil, err
		}
		source.Body = truncateRunes(source.Body, draftSourceMaxRunes)
		sources = append(sources, source)
	}
	return sources, nil
}

func draftEngine(targetKind models.ParadigmTargetKind, input *string, sources []DraftAssetSource) (*string, error) {
	if targetKind != models.ParadigmTargetKindDiagram {
		if input != nil {
			return nil, fmt.Errorf("%w: engine is only valid for diagram paradigms", ErrInvalidRequest)
		}
		return nil, nil
	}
	if input != nil && strings.TrimSpace(*input) != "" {
		value := strings.TrimSpace(*input)
		return &value, nil
	}
	for _, source := range sources {
		if source.AssetKind == models.ParadigmAssetKindDiagram && strings.TrimSpace(source.Engine) != "" {
			value := strings.TrimSpace(source.Engine)
			return &value, nil
		}
	}
	return nil, fmt.Errorf("%w: engine is required for diagram drafts without a diagram source", ErrInvalidRequest)
}

func (s *Service) inheritedLinks(ctx context.Context, rows []*models.Paradigm) ([]DraftAssetReference, error) {
	seen := make(map[string]struct{})
	links := make([]DraftAssetReference, 0)
	for _, row := range rows {
		current, err := s.repo.ListLinksByParadigm(ctx, row.ID)
		if err != nil {
			return nil, err
		}
		for _, link := range current {
			key := string(link.AssetKind) + ":" + link.AssetID.String()
			if _, duplicate := seen[key]; duplicate {
				continue
			}
			seen[key] = struct{}{}
			links = append(links, DraftAssetReference{AssetKind: link.AssetKind, ID: link.AssetID.String()})
		}
	}
	return links, nil
}

func (s *Service) completeDraft(ctx context.Context, targetKind models.ParadigmTargetKind, systemPrompt, userPrompt string) (draftOutput, error) {
	if s == nil || s.provider == nil || !s.provider.Available() {
		return draftOutput{}, ErrDraftLLMUnavailable
	}
	result, err := s.provider.Complete(ctx, generationruntime.CompletionRequest{
		Model: s.model, SystemPrompt: systemPrompt, UserPrompt: userPrompt, MaxTokens: 6000, Temperature: 0.2,
	})
	if err != nil {
		return draftOutput{}, fmt.Errorf("%w: %v", ErrDraftLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return draftOutput{}, fmt.Errorf("%w: empty completion", ErrDraftLLMFailed)
	}
	return parseDraftOutput(result.Content, draftSections(targetKind))
}

func parseDraftOutput(raw string, sections []string) (draftOutput, error) {
	cleaned, err := stripDraftJSONFence(raw)
	if err != nil {
		return draftOutput{}, invalidDraftOutput(err)
	}
	decoder := json.NewDecoder(strings.NewReader(cleaned))
	decoder.DisallowUnknownFields()
	var output draftOutput
	if err := decoder.Decode(&output); err != nil {
		return draftOutput{}, invalidDraftOutput(fmt.Errorf("decode JSON: %w", err))
	}
	var trailing any
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		if err == nil {
			return draftOutput{}, invalidDraftOutput(errors.New("trailing JSON value"))
		}
		return draftOutput{}, invalidDraftOutput(fmt.Errorf("trailing content: %w", err))
	}
	output.Title = strings.TrimSpace(output.Title)
	output.Summary = strings.TrimSpace(output.Summary)
	output.BodyMarkdown = strings.TrimSpace(output.BodyMarkdown)
	output.Applicability = strings.TrimSpace(output.Applicability)
	// applicability 顶层字段与 body 的「适用边界」小节承载同一信息，模型常只填后者；
	// 顶层为空时从末节（各骨架的最后一节恒为适用边界）派生，避免冗余 schema 造成必败。
	if output.Applicability == "" && len(sections) > 0 {
		output.Applicability = extractSectionBody(output.BodyMarkdown, sections[len(sections)-1])
	}
	if output.Title == "" || output.Summary == "" {
		return draftOutput{}, invalidDraftOutput(errors.New("title and summary are required"))
	}
	if strings.HasPrefix(output.BodyMarkdown, "---") {
		return draftOutput{}, invalidDraftOutput(errors.New("body_markdown must not contain front matter"))
	}
	if err := validateDraftSections(output.BodyMarkdown, sections); err != nil {
		return draftOutput{}, invalidDraftOutput(err)
	}
	return output, nil
}

func invalidDraftOutput(cause error) error { return fmt.Errorf("%w: %v", ErrInvalidDraftOutput, cause) }

func stripDraftJSONFence(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if !strings.HasPrefix(trimmed, "```") {
		return trimmed, nil
	}
	lines := strings.Split(trimmed, "\n")
	if len(lines) < 3 || (strings.TrimSpace(lines[0]) != "```json" && strings.TrimSpace(lines[0]) != "```") || strings.TrimSpace(lines[len(lines)-1]) != "```" {
		return "", errors.New("malformed JSON code fence")
	}
	return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n")), nil
}

func draftSystemPrompt(targetKind models.ParadigmTargetKind, engine *string, fusion bool) string {
	sections := draftSections(targetKind)
	var b strings.Builder
	if fusion {
		b.WriteString("你是范式融合器。合并各源范式同名章节的可迁移方法；存在冲突时必须在对应章节明确标注“冲突：”。范式只是指导性参照，不是强制符合度门禁。\n")
	} else {
		b.WriteString("你是范式起草器。根据用户意图和拥有的源资产，起草可编辑、可迁移的方法论；范式只是指导性参照，不是强制符合度门禁。\n")
	}
	b.WriteString("不要编造源内容没有支撑的具体事实。只输出一个 JSON 对象，不要解释或输出 JSON 以外的文字：")
	b.WriteString(`{"title":"范式短名","summary":"卡片摘要","body_markdown":"分节正文","applicability":"适用与不适用边界"}`)
	b.WriteString("\nbody_markdown 不要 front-matter 或一级标题，必须严格依次只含以下二级标题，且每节非空：\n")
	for _, section := range sections {
		fmt.Fprintf(&b, "## %s\n", section)
	}
	if engine != nil {
		fmt.Fprintf(&b, "该图范式绑定 engine=%s；引擎能力边界必须明确此限制。\n", *engine)
	}
	return b.String()
}

func draftUserPrompt(targetKind models.ParadigmTargetKind, intent string, sources []DraftAssetSource) string {
	var b strings.Builder
	fmt.Fprintf(&b, "target_kind: %s\n用户意图: %s\n", targetKind, intent)
	for i, source := range sources {
		fmt.Fprintf(&b, "\n--- 源资产 %d ---\nasset_kind: %s\nasset_id: %s\n标题: %s\n", i+1, source.AssetKind, source.ID, source.Title)
		if source.Engine != "" {
			fmt.Fprintf(&b, "engine: %s\n", source.Engine)
		}
		fmt.Fprintf(&b, "正文：\n%s\n", source.Body)
	}
	return b.String()
}

func fusionUserPrompt(rows []*models.Paradigm) string {
	var b strings.Builder
	for i, row := range rows {
		fmt.Fprintf(&b, "\n--- 源范式 %d ---\nid: %s\n标题: %s\n出身: %s\n正文：\n%s\n", i+1, row.ID, row.Title, row.Origin, row.BodyMarkdown)
	}
	return b.String()
}

func draftSections(kind models.ParadigmTargetKind) []string {
	switch kind {
	case models.ParadigmTargetKindCodeset:
		return []string{"定位与理念", "架构章法", "数据与接口章法", "工程惯例", "部署运维章法", "UI·UX 章法", "适用边界"}
	case models.ParadigmTargetKindDocument:
		return []string{"立意与视角", "谋篇布局", "论证与逻辑手法", "语言风格", "适用边界"}
	case models.ParadigmTargetKindDiagram:
		return []string{"意图与抽象层级", "信息组织与布局逻辑", "视觉风格", "引擎能力边界", "适用边界"}
	case models.ParadigmTargetKindTable:
		return []string{"schema 设计逻辑", "每列呈现语义", "适用边界"}
	default:
		return nil
	}
}

// extractSectionBody 返回 markdown 中指定二级标题小节的正文（去空白）；未命中返回空串。
func extractSectionBody(markdown, sectionTitle string) string {
	lines := strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n")
	var body strings.Builder
	capturing := false
	for _, line := range lines {
		if strings.HasPrefix(line, "## ") {
			capturing = strings.TrimSpace(strings.TrimPrefix(line, "## ")) == sectionTitle
			continue
		}
		if capturing {
			body.WriteString(line)
			body.WriteByte('\n')
		}
	}
	return strings.TrimSpace(body.String())
}

func validateDraftSections(markdown string, required []string) error {
	lines := strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n")
	titles := make([]string, 0, len(required))
	bodies := make([]strings.Builder, 0, len(required))
	current := -1
	for _, line := range lines {
		if strings.HasPrefix(line, "## ") {
			titles = append(titles, strings.TrimSpace(strings.TrimPrefix(line, "## ")))
			bodies = append(bodies, strings.Builder{})
			current = len(titles) - 1
			continue
		}
		if current >= 0 {
			bodies[current].WriteString(line)
			bodies[current].WriteByte('\n')
		}
	}
	if len(titles) != len(required) {
		return fmt.Errorf("second-level sections = %d, want %d", len(titles), len(required))
	}
	for i, want := range required {
		if titles[i] != want {
			return fmt.Errorf("section %d = %q, want %q", i+1, titles[i], want)
		}
		if strings.TrimSpace(bodies[i].String()) == "" {
			return fmt.Errorf("section %q is empty", want)
		}
	}
	return nil
}

func truncateRunes(value string, limit int) string {
	runes := []rune(value)
	if len(runes) <= limit {
		return value
	}
	return string(runes[:limit])
}

func cloneString(input *string) *string {
	if input == nil {
		return nil
	}
	value := strings.TrimSpace(*input)
	return &value
}
