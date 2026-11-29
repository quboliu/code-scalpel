// Package codesetreverse implements S3a's codeset-only two-hop reverse
// design pipeline. It deliberately depends on narrow ports so the pipeline is
// testable without a live graph, Space, or LLM.
package codesetreverse

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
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
		Model: r.model, MaxTokens: 2400, Temperature: 0.2, JSONObject: true,
		SystemPrompt: "Write a short reverse-design note in Chinese using only the supplied facts. If evidence is insufficient, say so explicitly. Cite each claim with the supplied URL in a [证据](...) link. Return a single JSON object with one string field named markdown. Omit YAML front matter. Limit your answer to a few concrete observations.",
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
	fmt.Fprintf(&b, "Project: %s\nLanguage: %s\nSection: %s\n", project.Name, project.Language, spec.Name)
	if len(facts) == 0 {
		b.WriteString("This section has no corresponding facts. Return a short statement of insufficient evidence.\n")
		return b.String()
	}
	b.WriteString("Source facts:\n")
	for _, file := range facts {
		fmt.Fprintf(&b, "- Source: %s\n  Evidence URL: %s\n  Contents:\n%s\n", file.Path, evidenceURL(project.ID, file.Path), file.Content)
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

// The prose comes from the model. Section names and links are product identifiers
// and can be assembled from the eight Space files that were actually published.
var paradigmSections = []struct {
	Key, Title string
	Sources    []int
}{
	{"positioning", "定位与理念", []int{1}},
	{"architecture", "架构章法", []int{2}},
	{"data_interfaces", "数据与接口章法", []int{3, 4}},
	{"engineering", "工程惯例", []int{5, 7}},
	{"operations", "部署运维章法", []int{6}},
	{"user_experience", "UI·UX 章法", []int{8}},
	{"limits", "适用边界", []int{1, 8}},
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
		fmt.Fprintf(&source, "\n### %s\nEvidence URL: %s\n%s\n", doc.Spec.Name, evidenceURL(project.ID, doc.Spec.Path), body)
	}
	result, err := r.provider.Complete(ctx, generationruntime.CompletionRequest{
		Model: r.model, MaxTokens: 5000, Temperature: 0.2, JSONObject: true,
		SystemPrompt: "Extract a reusable engineering method in Chinese from the eight supplied notes. Return one JSON object with exactly these top-level fields: title (string), summary (string), applicability (short string), and sections (object). The sections object has exactly seven string fields: positioning (note 1), architecture (note 2), data_interfaces (notes 3 and 4), engineering (notes 5 and 7), operations (note 6), user_experience (note 8), limits (notes 1 and 8). For each field write one short paragraph grounded only in the indicated notes. State missing evidence explicitly. Omit Markdown headings and links; the renderer supplies the published source references.",
		UserPrompt:   fmt.Sprintf("Project: %s\nProject ID: %s\nSource notes: %s", project.Name, project.ID, source.String()),
	})
	if err != nil {
		return paradigmOutput{}, fmt.Errorf("%w: %v", ErrLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return paradigmOutput{}, fmt.Errorf("%w: empty paradigm", ErrLLMFailed)
	}
	var response struct {
		Title         string            `json:"title"`
		Summary       string            `json:"summary"`
		Applicability string            `json:"applicability"`
		Sections      map[string]string `json:"sections"`
	}
	if err := decodeJSONObject(result.Content, &response); err != nil {
		return paradigmOutput{}, err
	}
	output := paradigmOutput{Title: strings.TrimSpace(response.Title), Summary: strings.TrimSpace(response.Summary), Applicability: strings.TrimSpace(response.Applicability)}
	if output.Applicability == "" {
		output.Applicability = strings.TrimSpace(response.Sections["limits"])
	}
	if output.Title == "" || output.Summary == "" || output.Applicability == "" || len(response.Sections) != len(paradigmSections) {
		return paradigmOutput{}, fmt.Errorf("%w: paradigm fields are incomplete", ErrInvalidLLMOutput)
	}
	var markdown strings.Builder
	for _, spec := range paradigmSections {
		body := strings.TrimSpace(response.Sections[spec.Key])
		if body == "" || strings.HasPrefix(body, "---") || strings.HasPrefix(body, "#") || strings.Contains(body, "\n#") {
			return paradigmOutput{}, fmt.Errorf("%w: invalid paragraph for %s", ErrInvalidLLMOutput, spec.Key)
		}
		fmt.Fprintf(&markdown, "## %s\n\n%s\n\n", spec.Title, body)
		for i, number := range spec.Sources {
			if i > 0 {
				markdown.WriteString(" · ")
			}
			fmt.Fprintf(&markdown, "[证据](%s)", evidenceURL(project.ID, sections[number-1].Path))
		}
		markdown.WriteString("\n\n")
	}
	output.BodyMarkdown = strings.TrimSpace(markdown.String())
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
	if err := decoder.Decode(&trailing); err != io.EOF {
		return fmt.Errorf("%w: trailing JSON", ErrInvalidLLMOutput)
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
	root := "/codesets/" + projectID.String()
	if strings.HasPrefix(filePath, "图谱/") {
		return root + "/graph"
	}
	if filePath == "项目元数据" {
		return root
	}
	return root + "/space?path=" + url.QueryEscape(filePath)
}
