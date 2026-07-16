// Package codesetreverse implements S3a's codeset-only two-hop reverse
// design pipeline. It deliberately depends on narrow ports so the pipeline is
// testable without a live graph, Space, or LLM.
package codesetreverse

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const minimumSuccessfulSections = 5

var (
	ErrLLMUnavailable       = errors.New("codeset reverse LLM provider is not configured")
	ErrLLMFailed            = errors.New("codeset reverse LLM call failed")
	ErrInvalidLLMOutput     = errors.New("codeset reverse returned invalid output")
	ErrInsufficientEvidence = errors.New("codeset reverse has insufficient evidence for paradigm extraction")
	ErrSkippedUserEdited    = errors.New("codeset system paradigm was edited by user")
)

type Project struct {
	ID          uuid.UUID
	OwnerID     uuid.UUID
	Name        string
	Description string
	Language    string
}

type SourceFile struct {
	Path    string
	Content string
}

type ProjectLoader interface {
	LoadProject(ctx context.Context, projectID uuid.UUID) (Project, error)
}

type SpaceReader interface {
	ListFiles(ctx context.Context, projectID, ownerID uuid.UUID) ([]SourceFile, error)
}

// GraphFactReader adapts existing graph read APIs into bounded deterministic
// facts. Failure to obtain graph facts is intentionally degradable: Space
// evidence can still produce the relevant "证据不足" section.
type GraphFactReader interface {
	ListFacts(ctx context.Context, projectID, ownerID uuid.UUID) []SourceFile
}

type MarkdownPublisher interface {
	PublishGeneratedMarkdown(ctx context.Context, projectID, ownerID uuid.UUID, req spaceapi.PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error)
}

// SystemParadigmWriter is an in-process-only port. Its implementation is the
// paradigm service's pipeline entry point; no public handler can invoke it.
type SystemParadigmWriter interface {
	PersistSystemPipelineParadigm(ctx context.Context, input SystemParadigmInput) (*models.Paradigm, error)
}

type SystemParadigmInput struct {
	OwnerID, AssetID                                        uuid.UUID
	Title, Summary, BodyMarkdown, Applicability, SourceMeta string
}

type Reverse struct {
	projects ProjectLoader
	space    SpaceReader
	graph    GraphFactReader
	publish  MarkdownPublisher
	writer   SystemParadigmWriter
	provider generationruntime.CompletionProvider
	model    string
}

func New(projects ProjectLoader, space SpaceReader, publish MarkdownPublisher, writer SystemParadigmWriter, provider generationruntime.CompletionProvider, model string) *Reverse {
	return &Reverse{projects: projects, space: space, publish: publish, writer: writer, provider: provider, model: strings.TrimSpace(model)}
}

func (r *Reverse) WithGraphFacts(graph GraphFactReader) *Reverse {
	r.graph = graph
	return r
}

type sectionSpec struct {
	Number int
	Name   string
	Path   string
	Hints  []string
}

var sections = []sectionSpec{
	{1, "需求定位", "逆向设计态/01-需求定位.md", []string{"readme", "overview", "docs/", "api/", "cmd/"}},
	{2, "架构设计", "逆向设计态/02-架构设计.md", []string{"internal/", "pkg/", "cmd/", "architecture", "adr", "图谱/架构"}},
	{3, "数据设计", "逆向设计态/03-数据设计.md", []string{"migration", "schema", "model", "entity", "sql", "图谱/数据"}},
	{4, "接口设计", "逆向设计态/04-接口设计.md", []string{"route", "handler", "proto", "openapi", "swagger", "api/", "图谱/接口"}},
	{5, "测试策略", "逆向设计态/05-测试策略.md", []string{"test", "spec", "coverage"}},
	{6, "部署运维", "逆向设计态/06-部署运维.md", []string{"docker", "compose", ".github/", "deploy", "ci"}},
	{7, "工程过程", "逆向设计态/07-工程过程.md", []string{"makefile", "go.mod", "package.json", "lint", "hook", "git"}},
	{8, "UIUX设计", "逆向设计态/08-UIUX设计.md", []string{"tailwind", "css", "component", "route", "page", "ui", "frontend"}},
}

// Extract completes all eight LLM synthesis calls before it writes any Space
// file. Therefore a synthesis failure cannot leave a half-published eight-set.
func (r *Reverse) Extract(ctx context.Context, job models.ParadigmExtractionJob) error {
	if r == nil || r.projects == nil || r.space == nil || r.publish == nil || r.writer == nil {
		return errors.New("codeset reverse pipeline is not configured")
	}
	if job.AssetKind != models.ParadigmAssetKindCodeset || job.AssetID == uuid.Nil {
		return fmt.Errorf("codeset reverse requires a codeset job")
	}
	if r.provider == nil || !r.provider.Available() {
		return ErrLLMUnavailable
	}
	project, err := r.projects.LoadProject(ctx, job.AssetID)
	if err != nil {
		return fmt.Errorf("load codeset project: %w", err)
	}
	if project.ID != job.AssetID || project.OwnerID == uuid.Nil {
		return errors.New("codeset project identity is invalid")
	}
	files, err := r.space.ListFiles(ctx, project.ID, project.OwnerID)
	if err != nil {
		return fmt.Errorf("read codeset Space: %w", err)
	}
	if r.graph != nil {
		files = append(files, r.graph.ListFacts(ctx, project.ID, project.OwnerID)...)
	}

	docs := make([]reverseDocument, 0, len(sections))
	successful := 0
	for _, spec := range sections {
		facts := selectFacts(project, files, spec)
		if len(facts) > 0 {
			successful++
		}
		body, err := r.synthesizeReverseDocument(ctx, project, spec, facts)
		if err != nil {
			return err
		}
		docs = append(docs, reverseDocument{Spec: spec, Body: body, Facts: facts})
	}

	// All outputs exist in memory now. Publish fixed paths with overwrite so a
	// re-analysis is idempotent rather than accumulating files.
	for _, doc := range docs {
		content := renderReverseDocument(project, job, doc)
		_, _, err := r.publish.PublishGeneratedMarkdown(ctx, project.ID, project.OwnerID, spaceapi.PublishGeneratedMarkdownRequest{
			Path: doc.Spec.Path, Content: content, Visibility: models.SpaceVisibilityProject,
			Overwrite: true, ChangeSummary: "自动更新逆向设计态：" + doc.Spec.Name,
			Metadata: map[string]any{"pipeline": "codeset_reverse", "reverse_design": true, "section": doc.Spec.Name, "source_job_id": job.ID.String()},
		})
		if err != nil {
			return fmt.Errorf("publish %s: %w", doc.Spec.Path, err)
		}
	}
	if successful < minimumSuccessfulSections {
		return fmt.Errorf("%w: %d/%d sections have source facts", ErrInsufficientEvidence, successful, len(sections))
	}

	output, err := r.synthesizeParadigm(ctx, project, docs)
	if err != nil {
		return err
	}
	meta, err := json.Marshal(map[string]any{
		"extraction_job_id": job.ID.String(), "pipeline": "codeset_reverse", "reverse_design_paths": reversePaths(docs),
	})
	if err != nil {
		return fmt.Errorf("marshal codeset paradigm source_meta: %w", err)
	}
	_, err = r.writer.PersistSystemPipelineParadigm(ctx, SystemParadigmInput{
		OwnerID: project.OwnerID, AssetID: project.ID, Title: output.Title, Summary: output.Summary,
		BodyMarkdown: renderParadigmMarkdown(project.ID, output), Applicability: output.Applicability, SourceMeta: string(meta),
	})
	if err != nil {
		return fmt.Errorf("persist system codeset paradigm: %w", err)
	}
	return nil
}

type reverseDocument struct {
	Spec  sectionSpec
	Body  string
	Facts []SourceFile
}

func selectFacts(project Project, files []SourceFile, spec sectionSpec) []SourceFile {
	matched := make([]SourceFile, 0, 6)
	for _, file := range files {
		lower := strings.ToLower(file.Path)
		for _, hint := range spec.Hints {
			if strings.Contains(lower, hint) {
				matched = append(matched, boundedFile(file))
				break
			}
		}
	}
	if spec.Number == 1 && len(matched) == 0 && strings.TrimSpace(project.Description) != "" {
		matched = append(matched, SourceFile{Path: "项目元数据", Content: project.Description})
	}
	sort.Slice(matched, func(i, j int) bool { return matched[i].Path < matched[j].Path })
	if len(matched) > 8 {
		matched = matched[:8]
	}
	return matched
}

func boundedFile(file SourceFile) SourceFile {
	const maxRunes = 4000
	runes := []rune(file.Content)
	if len(runes) > maxRunes {
		file.Content = string(runes[:maxRunes]) + "\n[内容已截断]"
	}
	return file
}

func (r *Reverse) synthesizeReverseDocument(ctx context.Context, project Project, spec sectionSpec, facts []SourceFile) (string, error) {
	result, err := r.provider.Complete(ctx, generationruntime.CompletionRequest{
		Model: r.model, MaxTokens: 2400, Temperature: 0.2,
		SystemPrompt: "你是代码项目逆向设计还原器。只能根据输入事实写中文 Markdown；事实不足时明确写‘证据不足’，不得编造。每条事实断言都附对应的 [证据](...) 链接。只输出一个 JSON 对象：{\"markdown\":\"...\"}，正文不可含 YAML front-matter。",
		UserPrompt:   reversePrompt(project, spec, facts),
	})
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return "", fmt.Errorf("%w: empty reverse document", ErrLLMFailed)
	}
	var output struct {
		Markdown string `json:"markdown"`
	}
	if err := decodeJSONObject(result.Content, &output); err != nil {
		return "", err
	}
	output.Markdown = strings.TrimSpace(output.Markdown)
	if output.Markdown == "" || strings.HasPrefix(output.Markdown, "---") {
		return "", fmt.Errorf("%w: reverse markdown is empty or has front matter", ErrInvalidLLMOutput)
	}
	return output.Markdown, nil
}

func reversePrompt(project Project, spec sectionSpec, facts []SourceFile) string {
	var b strings.Builder
	fmt.Fprintf(&b, "项目：%s\n语言：%s\n还原分节：%s\n", project.Name, project.Language, spec.Name)
	if len(facts) == 0 {
		b.WriteString("没有足够的对应事实；请输出简短的‘证据不足’说明。\n")
		return b.String()
	}
	b.WriteString("事实：\n")
	for _, file := range facts {
		fmt.Fprintf(&b, "- 路径：%s\n  证据：%s\n  内容：\n%s\n", file.Path, evidenceURL(project.ID, file.Path), file.Content)
	}
	return b.String()
}

func renderReverseDocument(project Project, job models.ParadigmExtractionJob, doc reverseDocument) string {
	return fmt.Sprintf("---\nreverse_design: true\nsection: %s\nsource_job_id: %s\nproject_id: %s\n---\n\n# %s\n\n%s\n",
		strconv.Quote(doc.Spec.Name), job.ID, project.ID, doc.Spec.Name, strings.TrimSpace(doc.Body))
}

type paradigmOutput struct {
	Title         string `json:"title"`
	Summary       string `json:"summary"`
	Applicability string `json:"applicability"`
	BodyMarkdown  string `json:"body_markdown"`
}

func (r *Reverse) synthesizeParadigm(ctx context.Context, project Project, docs []reverseDocument) (paradigmOutput, error) {
	// 跳② 把八件套全文拼进单次 completion。逐份限长，否则大项目（如 doris）拼接后
	// 超模型上下文窗口，LLM 调用失败（ErrLLMFailed）——与跳① boundedFile 同款纪律。
	const perDocMaxRunes = 3000
	var source strings.Builder
	for _, doc := range docs {
		body := doc.Body
		if runes := []rune(body); len(runes) > perDocMaxRunes {
			body = string(runes[:perDocMaxRunes]) + "\n[内容已截断]"
		}
		fmt.Fprintf(&source, "\n### %s\n%s\n", doc.Spec.Name, body)
	}
	result, err := r.provider.Complete(ctx, generationruntime.CompletionRequest{
		Model: r.model, MaxTokens: 5000, Temperature: 0.2,
		SystemPrompt: "你是代码范式抽取器。根据逆向设计态八件套抽掉项目专名，写可迁移的中文工程方法论。只输出 JSON：{title,summary,applicability,body_markdown}。body_markdown 不含 front-matter 或一级标题，且严格按七个二级标题：定位与理念、架构章法、数据与接口章法、工程惯例、部署运维章法、UI·UX 章法、适用边界。每节必须非空，并至少有一个 [证据](/projects/<id>/space?path=...) 链接。",
		UserPrompt:   fmt.Sprintf("项目：%s\n项目 ID：%s\n八件套：%s", project.Name, project.ID, source.String()),
	})
	if err != nil {
		return paradigmOutput{}, fmt.Errorf("%w: %v", ErrLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return paradigmOutput{}, fmt.Errorf("%w: empty paradigm", ErrLLMFailed)
	}
	var output paradigmOutput
	if err := decodeJSONObject(result.Content, &output); err != nil {
		return paradigmOutput{}, err
	}
	output.Title, output.Summary, output.Applicability, output.BodyMarkdown = strings.TrimSpace(output.Title), strings.TrimSpace(output.Summary), strings.TrimSpace(output.Applicability), strings.TrimSpace(output.BodyMarkdown)
	// applicability 顶层字段与 body 的「适用边界」末节承载同一信息，模型常只填后者；
	// 顶层为空时从末节派生，避免冗余 schema 造成必败（与 S5a drafting 同款根治）。
	if output.Applicability == "" {
		output.Applicability = sectionBody(output.BodyMarkdown, "适用边界")
	}
	if output.Title == "" || output.Summary == "" || output.Applicability == "" || strings.HasPrefix(output.BodyMarkdown, "---") {
		return paradigmOutput{}, fmt.Errorf("%w: paradigm fields are incomplete", ErrInvalidLLMOutput)
	}
	if err := validateParadigmSections(output.BodyMarkdown); err != nil {
		return paradigmOutput{}, err
	}
	return output, nil
}

func decodeJSONObject(raw string, target any) error {
	cleaned := strings.TrimSpace(raw)
	if strings.HasPrefix(cleaned, "```") {
		lines := strings.Split(cleaned, "\n")
		if len(lines) < 3 || strings.TrimSpace(lines[len(lines)-1]) != "```" {
			return fmt.Errorf("%w: malformed JSON fence", ErrInvalidLLMOutput)
		}
		cleaned = strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	decoder := json.NewDecoder(strings.NewReader(cleaned))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return fmt.Errorf("%w: decode JSON: %v", ErrInvalidLLMOutput, err)
	}
	var trailing any
	if err := decoder.Decode(&trailing); err == nil {
		return fmt.Errorf("%w: trailing JSON", ErrInvalidLLMOutput)
	}
	return nil
}

// sectionBody 返回指定二级标题小节的正文（去空白）；未命中返回空串。
func sectionBody(markdown, title string) string {
	lines := strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n")
	var body strings.Builder
	capturing := false
	for _, line := range lines {
		if heading, ok := strings.CutPrefix(line, "## "); ok {
			capturing = strings.TrimSpace(heading) == title
			continue
		}
		if capturing {
			body.WriteString(line)
			body.WriteByte('\n')
		}
	}
	return strings.TrimSpace(body.String())
}

func validateParadigmSections(markdown string) error {
	want := []string{"定位与理念", "架构章法", "数据与接口章法", "工程惯例", "部署运维章法", "UI·UX 章法", "适用边界"}
	lines := strings.Split(strings.ReplaceAll(markdown, "\r\n", "\n"), "\n")
	got := make([]string, 0, len(want))
	bodies := make([]strings.Builder, 0, len(want))
	current := -1
	for _, line := range lines {
		if strings.HasPrefix(line, "## ") {
			got = append(got, strings.TrimSpace(strings.TrimPrefix(line, "## ")))
			bodies = append(bodies, strings.Builder{})
			current = len(bodies) - 1
			continue
		}
		if current >= 0 {
			bodies[current].WriteString(line)
			bodies[current].WriteByte('\n')
		}
	}
	if len(got) != len(want) {
		return fmt.Errorf("%w: second-level section count = %d", ErrInvalidLLMOutput, len(got))
	}
	for i, name := range want {
		if got[i] != name || strings.TrimSpace(bodies[i].String()) == "" || !strings.Contains(bodies[i].String(), "[证据](") {
			return fmt.Errorf("%w: invalid section %q", ErrInvalidLLMOutput, name)
		}
	}
	return nil
}

func renderParadigmMarkdown(projectID uuid.UUID, output paradigmOutput) string {
	return fmt.Sprintf("---\nname: %s\ntarget_kind: codeset\norigin: system\napplicability: %s\nsource_assets: [%s]\n---\n\n# %s\n\n%s\n",
		strconv.Quote(output.Title), strconv.Quote(output.Applicability), strconv.Quote("codeset:"+projectID.String()), output.Title, output.BodyMarkdown)
}

func reversePaths(docs []reverseDocument) []string {
	out := make([]string, 0, len(docs))
	for _, doc := range docs {
		out = append(out, doc.Spec.Path)
	}
	return out
}

func evidenceURL(projectID uuid.UUID, filePath string) string {
	if strings.HasPrefix(filePath, "图谱/") {
		return "/projects/" + projectID.String() + "/visual"
	}
	return "/projects/" + projectID.String() + "/space?path=" + pathEscape(filePath)
}

func pathEscape(value string) string {
	return strings.ReplaceAll(strings.ReplaceAll(value, " ", "%20"), "#", "%23")
}
