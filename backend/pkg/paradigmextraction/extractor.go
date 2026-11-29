package paradigmextraction

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/codesetreverse"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const (
	documentInputMaxRunes = 32000
	diagramInputMaxRunes  = 32000
)

var (
	ErrLLMUnavailable    = errors.New("paradigm extraction LLM provider is not configured")
	ErrLLMFailed         = errors.New("paradigm extraction LLM call failed")
	ErrInvalidLLMOutput  = errors.New("paradigm extraction returned invalid output")
	ErrSkippedUserEdited = errors.New("system paradigm was edited by user")
)

type Extractor struct {
	db       *gorm.DB
	provider generationruntime.CompletionProvider
	model    string
	codeset  *codesetreverse.Reverse
}

func NewExtractor(db *gorm.DB, provider generationruntime.CompletionProvider, model string) *Extractor {
	return &Extractor{db: db, provider: provider, model: strings.TrimSpace(model)}
}

// WithCodesetReverse adds the S3a two-hop branch while retaining the S2a
// document/diagram extractor unchanged.
func (e *Extractor) WithCodesetReverse(reverse *codesetreverse.Reverse) *Extractor {
	e.codeset = reverse
	return e
}

// Extract produces and atomically persists one system paradigm. LLM output is
// fully parsed and validated before the transaction starts, so a malformed
// response cannot leave an identity row, version, or auto link behind.
func (e *Extractor) Extract(ctx context.Context, job models.ParadigmExtractionJob) error {
	if e == nil || e.db == nil {
		return errors.New("paradigm extractor database is not configured")
	}
	if !supportedAssetKind(job.AssetKind) {
		return fmt.Errorf("%w: %q", ErrUnsupportedAssetKind, job.AssetKind)
	}
	if job.AssetKind == models.ParadigmAssetKindCodeset {
		if e.codeset == nil {
			return errors.New("codeset reverse pipeline is not configured")
		}
		err := e.codeset.Extract(ctx, job)
		if errors.Is(err, codesetreverse.ErrSkippedUserEdited) {
			return ErrSkippedUserEdited
		}
		return err
	}

	input, err := e.loadAssetInput(ctx, job.AssetKind, job.AssetID)
	if err != nil {
		return err
	}
	existing, err := findLinkedSystemParadigm(e.db.WithContext(ctx), job.AssetKind, job.AssetID, false)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if err == nil && existing.UserEdited {
		return ErrSkippedUserEdited
	}
	if err == nil && sourceMetaJobID(existing.SourceMeta) == job.ID {
		return nil
	}
	if e.provider == nil || !e.provider.Available() {
		return ErrLLMUnavailable
	}

	result, err := e.provider.Complete(ctx, generationruntime.CompletionRequest{
		Model:        e.model,
		JSONObject:   true,
		SystemPrompt: extractionSystemPrompt(input),
		UserPrompt:   extractionUserPrompt(input),
		MaxTokens:    6000,
		Temperature:  0.2,
	})
	if err != nil {
		return fmt.Errorf("%w: %v", ErrLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return fmt.Errorf("%w: empty completion", ErrLLMFailed)
	}

	output, err := parseExtractionOutput(result.Content, input)
	if err != nil {
		return err
	}
	model := strings.TrimSpace(result.Model)
	if model == "" {
		model = e.model
	}
	provider := strings.TrimSpace(result.Provider)
	if provider == "" {
		provider = e.provider.Name()
	}
	meta, err := buildSourceMeta(job, input, output, provider, model)
	if err != nil {
		return err
	}
	body := renderParadigmMarkdown(input, output)

	return e.persist(ctx, job, input, output, body, meta)
}

type extractionAssetInput struct {
	Kind          models.ParadigmAssetKind
	ID            uuid.UUID
	OwnerID       uuid.UUID
	TargetKind    models.ParadigmTargetKind
	Title         string
	Body          string
	Engine        string
	EvidenceURL   string
	OriginalRunes int
	SentRunes     int
	Truncated     bool
	SHA256        string
}

func (e *Extractor) loadAssetInput(ctx context.Context, kind models.ParadigmAssetKind, assetID uuid.UUID) (extractionAssetInput, error) {
	switch kind {
	case models.ParadigmAssetKindDocument:
		var row models.Document
		if err := e.db.WithContext(ctx).First(&row, "id = ?", assetID).Error; err != nil {
			return extractionAssetInput{}, fmt.Errorf("load document %s: %w", assetID, err)
		}
		raw := row.Markdown
		if strings.TrimSpace(raw) == "" {
			raw = row.Content
		}
		body, truncated := truncateDocumentPreservingOutline(raw, documentInputMaxRunes)
		return newAssetInput(
			kind, row.ID, row.OwnerID, models.ParadigmTargetKindDocument,
			firstNonEmpty(strings.TrimSpace(row.Title), "无标题文档"), raw, body, "",
			"/documents/"+row.ID.String(), truncated,
		), nil
	case models.ParadigmAssetKindDiagram:
		var row models.DiagramSet
		if err := e.db.WithContext(ctx).First(&row, "id = ?", assetID).Error; err != nil {
			return extractionAssetInput{}, fmt.Errorf("load diagram %s: %w", assetID, err)
		}
		engine := strings.TrimSpace(row.Engine)
		if engine == "" {
			return extractionAssetInput{}, fmt.Errorf("diagram %s has no engine", assetID)
		}
		body, truncated := truncateHeadTail(row.Source, diagramInputMaxRunes)
		return newAssetInput(
			kind, row.ID, row.OwnerID, models.ParadigmTargetKindDiagram,
			firstNonEmpty(strings.TrimSpace(row.Name), "未命名图"), row.Source, body, engine,
			"/diagram-sets/"+row.ID.String(), truncated,
		), nil
	default:
		return extractionAssetInput{}, fmt.Errorf("%w: %q", ErrUnsupportedAssetKind, kind)
	}
}

func newAssetInput(
	kind models.ParadigmAssetKind,
	id, ownerID uuid.UUID,
	targetKind models.ParadigmTargetKind,
	title, rawBody, sentBody, engine, evidenceURL string,
	truncated bool,
) extractionAssetInput {
	digest := sha256.Sum256([]byte(rawBody))
	return extractionAssetInput{
		Kind:          kind,
		ID:            id,
		OwnerID:       ownerID,
		TargetKind:    targetKind,
		Title:         title,
		Body:          sentBody,
		Engine:        engine,
		EvidenceURL:   evidenceURL,
		OriginalRunes: utf8.RuneCountInString(rawBody),
		SentRunes:     utf8.RuneCountInString(sentBody),
		Truncated:     truncated,
		SHA256:        hex.EncodeToString(digest[:]),
	}
}

type extractionOutput struct {
	Title         string               `json:"title"`
	Summary       string               `json:"summary"`
	Applicability string               `json:"applicability"`
	ReverseDesign extractionReverseDoc `json:"reverse_design"`
	BodyMarkdown  string               `json:"body_markdown"`
}

type extractionReverseDoc struct {
	Intent  string   `json:"intent"`
	Outline []string `json:"outline"`
}

func parseExtractionOutput(raw string, input extractionAssetInput) (extractionOutput, error) {
	cleaned, err := stripSingleJSONFence(raw)
	if err != nil {
		return extractionOutput{}, invalidOutput(err)
	}
	decoder := json.NewDecoder(strings.NewReader(cleaned))
	decoder.DisallowUnknownFields()
	var output extractionOutput
	if err := decoder.Decode(&output); err != nil {
		return extractionOutput{}, invalidOutput(fmt.Errorf("decode JSON: %w", err))
	}
	var trailing any
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		if err == nil {
			return extractionOutput{}, invalidOutput(errors.New("trailing JSON value"))
		}
		return extractionOutput{}, invalidOutput(fmt.Errorf("trailing content: %w", err))
	}

	output.Title = strings.TrimSpace(output.Title)
	output.Summary = strings.TrimSpace(output.Summary)
	output.Applicability = strings.TrimSpace(output.Applicability)
	output.ReverseDesign.Intent = strings.TrimSpace(output.ReverseDesign.Intent)
	output.BodyMarkdown = strings.TrimSpace(output.BodyMarkdown)
	for i := range output.ReverseDesign.Outline {
		output.ReverseDesign.Outline[i] = strings.TrimSpace(output.ReverseDesign.Outline[i])
	}
	if output.Title == "" || output.Summary == "" || output.Applicability == "" {
		return extractionOutput{}, invalidOutput(errors.New("title, summary, and applicability are required"))
	}
	if output.ReverseDesign.Intent == "" {
		return extractionOutput{}, invalidOutput(errors.New("reverse_design.intent is required"))
	}
	if input.Kind == models.ParadigmAssetKindDocument {
		if len(output.ReverseDesign.Outline) == 0 {
			return extractionOutput{}, invalidOutput(errors.New("document reverse_design.outline is required"))
		}
		for _, item := range output.ReverseDesign.Outline {
			if item == "" {
				return extractionOutput{}, invalidOutput(errors.New("document reverse_design.outline contains an empty item"))
			}
		}
	}
	if strings.HasPrefix(output.BodyMarkdown, "---") {
		return extractionOutput{}, invalidOutput(errors.New("body_markdown must not contain front matter"))
	}
	if err := validateMarkdownSections(output.BodyMarkdown, requiredSections(input.Kind), input.EvidenceURL); err != nil {
		return extractionOutput{}, invalidOutput(err)
	}
	return output, nil
}

func invalidOutput(cause error) error {
	return fmt.Errorf("%w: %v", ErrInvalidLLMOutput, cause)
}

func stripSingleJSONFence(raw string) (string, error) {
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

func requiredSections(kind models.ParadigmAssetKind) []string {
	if kind == models.ParadigmAssetKindDocument {
		return []string{
			"立意与视角",
			"谋篇布局",
			"论证与逻辑手法",
			"语言风格",
			"适用边界",
		}
	}
	return []string{
		"意图与抽象层级",
		"信息组织与布局逻辑",
		"视觉风格",
		"引擎能力边界",
		"适用边界",
	}
}

func validateMarkdownSections(markdown string, required []string, evidenceURL string) error {
	lines := strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n")
	type section struct {
		title string
		body  strings.Builder
	}
	sections := make([]section, 0, len(required))
	current := -1
	for _, line := range lines {
		if strings.HasPrefix(line, "## ") {
			sections = append(sections, section{title: strings.TrimSpace(strings.TrimPrefix(line, "## "))})
			current = len(sections) - 1
			continue
		}
		if current >= 0 {
			sections[current].body.WriteString(line)
			sections[current].body.WriteByte('\n')
		}
	}
	if len(sections) != len(required) {
		return fmt.Errorf("second-level sections = %d, want %d", len(sections), len(required))
	}
	for i, want := range required {
		if sections[i].title != want {
			return fmt.Errorf("section %d = %q, want %q", i+1, sections[i].title, want)
		}
		body := strings.TrimSpace(sections[i].body.String())
		if body == "" {
			return fmt.Errorf("section %q is empty", want)
		}
		if !strings.Contains(body, "["+"证据"+"]("+evidenceURL+")") {
			return fmt.Errorf("section %q has no source evidence link %s", want, evidenceURL)
		}
	}
	return nil
}

func extractionSystemPrompt(input extractionAssetInput) string {
	sections := requiredSections(input.Kind)
	var b strings.Builder
	b.WriteString("你是范式抽取器。从成品中先还原设计意图，再抽掉专名与偶然细节，提炼可迁移的方法论。\n")
	b.WriteString("严禁编造超出源资产的断言。语言使用中文，内容要具体可操作。\n")
	if input.Kind == models.ParadigmAssetKindDiagram {
		fmt.Fprintf(&b, "本范式必须绑定引擎 %s，引擎能力边界必须明说，不可写成引擎无关通则。\n", input.Engine)
	} else {
		b.WriteString("先在 reverse_design 写出「立意说明 + 大纲」，再产出文章方法论。\n")
	}
	b.WriteString("只输出一个 JSON 对象，不要解释，不要输出 JSON 以外的文字。精确字段为：\n")
	b.WriteString(`{"title":"范式短名","summary":"卡片摘要","applicability":"适用与不适用边界","reverse_design":{"intent":"设计意图说明","outline":["大纲项"]},"body_markdown":"仅五个二级分节"}`)
	b.WriteString("\nbody_markdown 不要写 front-matter 或一级标题，必须严格依次只含以下五个二级标题：\n")
	for _, section := range sections {
		fmt.Fprintf(&b, "## %s\n", section)
	}
	fmt.Fprintf(&b, "每个分节至少有一条可验证断言，并在该断言后原样附上（[证据](%s)）。", input.EvidenceURL)
	return b.String()
}

func extractionUserPrompt(input extractionAssetInput) string {
	var b strings.Builder
	fmt.Fprintf(&b, "asset_kind: %s\nasset_id: %s\n标题: %s\n", input.Kind, input.ID, input.Title)
	if input.Engine != "" {
		fmt.Fprintf(&b, "引擎: %s\n", input.Engine)
	}
	fmt.Fprintf(&b, "证据路由: %s\n输入是否截断: %t\n\n源内容：\n%s", input.EvidenceURL, input.Truncated, input.Body)
	return b.String()
}

func renderParadigmMarkdown(input extractionAssetInput, output extractionOutput) string {
	var b strings.Builder
	b.WriteString("---\n")
	b.WriteString("name: ")
	b.WriteString(strconv.Quote(output.Title))
	b.WriteString("\ntarget_kind: ")
	b.WriteString(string(input.TargetKind))
	b.WriteString("\norigin: system\n")
	if input.Engine != "" {
		b.WriteString("engine: ")
		b.WriteString(strconv.Quote(input.Engine))
		b.WriteByte('\n')
	}
	b.WriteString("applicability: ")
	b.WriteString(strconv.Quote(output.Applicability))
	b.WriteString("\nsource_assets: [")
	b.WriteString(strconv.Quote(string(input.Kind) + ":" + input.ID.String()))
	b.WriteString("]\n---\n\n# ")
	b.WriteString(output.Title)
	b.WriteString("\n\n")
	b.WriteString(strings.TrimSpace(output.BodyMarkdown))
	b.WriteByte('\n')
	return b.String()
}

func buildSourceMeta(
	job models.ParadigmExtractionJob,
	input extractionAssetInput,
	output extractionOutput,
	provider, model string,
) (string, error) {
	payload := map[string]any{
		"extraction_job_id": job.ID.String(),
		"provider":          provider,
		"model":             model,
		"input_summary": map[string]any{
			"asset_kind":     input.Kind,
			"asset_id":       input.ID.String(),
			"title":          input.Title,
			"sha256":         input.SHA256,
			"original_runes": input.OriginalRunes,
			"sent_runes":     input.SentRunes,
			"truncated":      input.Truncated,
		},
		"reverse_design": output.ReverseDesign,
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("marshal extraction source_meta: %w", err)
	}
	return string(encoded), nil
}

func (e *Extractor) persist(
	ctx context.Context,
	job models.ParadigmExtractionJob,
	input extractionAssetInput,
	output extractionOutput,
	body, sourceMeta string,
) error {
	return e.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := assertAssetSnapshotCurrent(tx, input); err != nil {
			return err
		}
		existing, err := findLinkedSystemParadigm(tx, input.Kind, input.ID, true)
		if errors.Is(err, gorm.ErrRecordNotFound) {
			row := &models.Paradigm{
				ID:            uuid.New(),
				OwnerID:       input.OwnerID,
				Visibility:    models.ParadigmVisibilityPrivate,
				TargetKind:    input.TargetKind,
				Origin:        models.ParadigmOriginSystem,
				Title:         output.Title,
				Summary:       output.Summary,
				BodyMarkdown:  body,
				Engine:        enginePointer(input.Engine),
				Applicability: output.Applicability,
				UserEdited:    false,
				SourceMeta:    sourceMeta,
			}
			if err := tx.Create(row).Error; err != nil {
				return err
			}
			link := &models.ParadigmAssetLink{
				ID:         uuid.New(),
				ParadigmID: row.ID,
				AssetKind:  input.Kind,
				AssetID:    input.ID,
				LinkOrigin: models.ParadigmLinkOriginAuto,
				CreatedBy:  input.OwnerID,
			}
			return tx.Create(link).Error
		}
		if err != nil {
			return err
		}
		if existing.OwnerID != input.OwnerID || existing.TargetKind != input.TargetKind {
			return errors.New("linked system paradigm identity does not match asset")
		}
		if existing.UserEdited {
			return ErrSkippedUserEdited
		}
		if sourceMetaJobID(existing.SourceMeta) == job.ID {
			return nil
		}

		var maxVersion int
		if err := tx.Model(&models.ParadigmVersion{}).
			Where("paradigm_id = ?", existing.ID).
			Select("COALESCE(MAX(version_no), 0)").Scan(&maxVersion).Error; err != nil {
			return err
		}
		version := &models.ParadigmVersion{
			ID:           uuid.New(),
			ParadigmID:   existing.ID,
			VersionNo:    maxVersion + 1,
			BodyMarkdown: existing.BodyMarkdown,
			Label:        "自动抽取前快照",
			CreatedBy:    input.OwnerID,
		}
		if err := tx.Create(version).Error; err != nil {
			return err
		}
		return tx.Model(&models.Paradigm{}).Where("id = ?", existing.ID).Updates(map[string]any{
			"title":         output.Title,
			"summary":       output.Summary,
			"body_markdown": body,
			"engine":        enginePointer(input.Engine),
			"applicability": output.Applicability,
			"source_meta":   sourceMeta,
		}).Error
	})
}

func sourceMetaJobID(raw string) uuid.UUID {
	if strings.TrimSpace(raw) == "" {
		return uuid.Nil
	}
	var payload struct {
		ExtractionJobID string `json:"extraction_job_id"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return uuid.Nil
	}
	id, err := uuid.Parse(payload.ExtractionJobID)
	if err != nil {
		return uuid.Nil
	}
	return id
}

func assertAssetSnapshotCurrent(tx *gorm.DB, input extractionAssetInput) error {
	var raw string
	var ownerID uuid.UUID
	switch input.Kind {
	case models.ParadigmAssetKindDocument:
		var row models.Document
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "id = ?", input.ID).Error; err != nil {
			return err
		}
		ownerID = row.OwnerID
		if firstNonEmpty(strings.TrimSpace(row.Title), "无标题文档") != input.Title {
			return errors.New("asset changed during paradigm extraction")
		}
		raw = row.Markdown
		if strings.TrimSpace(raw) == "" {
			raw = row.Content
		}
	case models.ParadigmAssetKindDiagram:
		var row models.DiagramSet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "id = ?", input.ID).Error; err != nil {
			return err
		}
		ownerID = row.OwnerID
		if firstNonEmpty(strings.TrimSpace(row.Name), "未命名图") != input.Title {
			return errors.New("asset changed during paradigm extraction")
		}
		raw = row.Source
		if strings.TrimSpace(row.Engine) != input.Engine {
			return errors.New("asset changed during paradigm extraction")
		}
	default:
		return fmt.Errorf("%w: %q", ErrUnsupportedAssetKind, input.Kind)
	}
	if ownerID != input.OwnerID {
		return errors.New("asset owner changed during paradigm extraction")
	}
	digest := sha256.Sum256([]byte(raw))
	if hex.EncodeToString(digest[:]) != input.SHA256 {
		return errors.New("asset changed during paradigm extraction")
	}
	return nil
}

func findLinkedSystemParadigm(db *gorm.DB, assetKind models.ParadigmAssetKind, assetID uuid.UUID, forUpdate bool) (*models.Paradigm, error) {
	type paradigmIDRow struct {
		ID uuid.UUID
	}
	var selected paradigmIDRow
	result := db.Table("paradigms AS p").Select("p.id").
		Joins("JOIN paradigm_asset_links AS l ON l.paradigm_id = p.id").
		Where("l.asset_kind = ? AND l.asset_id = ? AND l.link_origin = ? AND p.origin = ?",
			assetKind, assetID, models.ParadigmLinkOriginAuto, models.ParadigmOriginSystem).
		Order("p.updated_at DESC, p.id ASC").Limit(1).Scan(&selected)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 || selected.ID == uuid.Nil {
		return nil, gorm.ErrRecordNotFound
	}
	query := db
	if forUpdate {
		query = query.Clauses(clause.Locking{Strength: "UPDATE"})
	}
	var row models.Paradigm
	if err := query.First(&row, "id = ?", selected.ID).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

func enginePointer(engine string) *string {
	if strings.TrimSpace(engine) == "" {
		return nil
	}
	value := strings.TrimSpace(engine)
	return &value
}

func truncateDocumentPreservingOutline(raw string, maxRunes int) (string, bool) {
	if utf8.RuneCountInString(raw) <= maxRunes {
		return raw, false
	}
	outline := documentOutline(raw, 5000)
	marker := "\n\n[中间内容已截断；保留结构骨架]\n" + outline + "\n[继续自原文结尾]\n\n"
	markerRunes := utf8.RuneCountInString(marker)
	remaining := maxRunes - markerRunes
	if remaining < 2 {
		return string([]rune(raw)[:maxRunes]), true
	}
	head := remaining * 2 / 3
	tail := remaining - head
	runes := []rune(raw)
	return string(runes[:head]) + marker + string(runes[len(runes)-tail:]), true
}

func documentOutline(raw string, maxRunes int) string {
	var b strings.Builder
	for _, line := range strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n") {
		trimmed := strings.TrimSpace(line)
		if !strings.HasPrefix(trimmed, "#") {
			continue
		}
		if b.Len() > 0 {
			b.WriteByte('\n')
		}
		b.WriteString(trimmed)
		if utf8.RuneCountInString(b.String()) >= maxRunes {
			break
		}
	}
	outline := []rune(b.String())
	if len(outline) > maxRunes {
		outline = outline[:maxRunes]
	}
	return string(outline)
}

func truncateHeadTail(raw string, maxRunes int) (string, bool) {
	runes := []rune(raw)
	if len(runes) <= maxRunes {
		return raw, false
	}
	marker := []rune("\n\n[中间内容已截断]\n\n")
	remaining := maxRunes - len(marker)
	head := remaining * 2 / 3
	tail := remaining - head
	return string(runes[:head]) + string(marker) + string(runes[len(runes)-tail:]), true
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}
