package codesetreverse

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

type reverseTestProjects struct{ project Project }

func (p reverseTestProjects) LoadProject(context.Context, uuid.UUID) (Project, error) {
	return p.project, nil
}

type reverseTestSpace struct{ files []SourceFile }

func (s reverseTestSpace) ListFiles(context.Context, uuid.UUID, uuid.UUID) ([]SourceFile, error) {
	return s.files, nil
}

type reverseTestPublisher struct {
	requests []spaceapi.PublishGeneratedMarkdownRequest
}

func (p *reverseTestPublisher) PublishGeneratedMarkdown(_ context.Context, _ uuid.UUID, _ uuid.UUID, req spaceapi.PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	p.requests = append(p.requests, req)
	return &models.ProjectSpaceItem{Path: req.Path}, nil, nil
}

type reverseTestWriter struct{ inputs []SystemParadigmInput }

func (w *reverseTestWriter) PersistSystemPipelineParadigm(_ context.Context, input SystemParadigmInput) (*models.Paradigm, error) {
	w.inputs = append(w.inputs, input)
	return &models.Paradigm{ID: uuid.New()}, nil
}

type reverseTestProvider struct {
	calls  int
	failAt int
}

func (p *reverseTestProvider) Name() string    { return "reverse-test" }
func (p *reverseTestProvider) Available() bool { return true }
func (p *reverseTestProvider) Complete(_ context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	p.calls++
	if p.failAt == p.calls {
		return nil, errors.New("synthetic provider failure")
	}
	if req.MaxTokens == 2400 {
		return &generationruntime.CompletionResult{Content: `{"markdown":"根据事实还原。([证据](/projects/test/space?path=README.md))"}`}, nil
	}
	paragraphs := map[string]string{}
	for _, spec := range paradigmSections {
		paragraphs[spec.Key] = "Use verified release evidence."
	}
	response, _ := json.Marshal(map[string]any{"title": "Release review", "summary": "Evidence-backed review", "applicability": "", "sections": paragraphs})
	return &generationruntime.CompletionResult{Content: string(response)}, nil
}

func TestReversePublishesEightFixedPathsThenPersistsSystemParadigm(t *testing.T) {
	project := Project{ID: uuid.New(), OwnerID: uuid.New(), Name: "example", Language: "go", Description: "service"}
	publisher := &reverseTestPublisher{}
	writer := &reverseTestWriter{}
	provider := &reverseTestProvider{}
	reverse := New(reverseTestProjects{project}, reverseTestSpace{files: completeFactFiles()}, publisher, writer, provider, "model")
	job := models.ParadigmExtractionJob{ID: uuid.New(), AssetKind: models.ParadigmAssetKindCodeset, AssetID: project.ID}
	if err := reverse.Extract(t.Context(), job); err != nil {
		t.Fatalf("Extract: %v", err)
	}
	if provider.calls != 9 {
		t.Fatalf("provider calls = %d, want 9", provider.calls)
	}
	if len(publisher.requests) != 8 {
		t.Fatalf("published = %d, want 8", len(publisher.requests))
	}
	for i, request := range publisher.requests {
		if request.Path != sections[i].Path || !request.Overwrite || request.Metadata["reverse_design"] != true {
			t.Fatalf("publish request %d = %#v", i, request)
		}
	}
	if len(writer.inputs) != 1 {
		t.Fatalf("writer calls = %d", len(writer.inputs))
	}
	input := writer.inputs[0]
	if input.Applicability != "Use verified release evidence." || strings.Count(input.BodyMarkdown, "## ") != 7 {
		t.Fatalf("unexpected rendered paradigm: %s", input.BodyMarkdown)
	}
	for _, source := range sections {
		if !strings.Contains(input.BodyMarkdown, evidenceURL(project.ID, source.Path)) {
			t.Fatalf("missing published source %s", source.Path)
		}
	}
	if input.OwnerID != project.OwnerID || input.AssetID != project.ID || !strings.Contains(input.BodyMarkdown, "target_kind: codeset") || !strings.Contains(input.SourceMeta, job.ID.String()) {
		t.Fatalf("writer input = %#v", input)
	}

	if err := reverse.Extract(t.Context(), job); err != nil {
		t.Fatalf("idempotent rerun: %v", err)
	}
	if len(publisher.requests) != 16 {
		t.Fatalf("rerun must overwrite same 8 paths, requests = %d", len(publisher.requests))
	}
	for i := 0; i < 8; i++ {
		if publisher.requests[i+8].Path != publisher.requests[i].Path || !publisher.requests[i+8].Overwrite {
			t.Fatalf("rerun request %d = %#v", i, publisher.requests[i+8])
		}
	}
}

func TestReverseSynthesisFailurePublishesNothing(t *testing.T) {
	project := Project{ID: uuid.New(), OwnerID: uuid.New(), Name: "example"}
	publisher, writer := &reverseTestPublisher{}, &reverseTestWriter{}
	reverse := New(reverseTestProjects{project}, reverseTestSpace{files: completeFactFiles()}, publisher, writer, &reverseTestProvider{failAt: 3}, "model")
	err := reverse.Extract(t.Context(), models.ParadigmExtractionJob{ID: uuid.New(), AssetKind: models.ParadigmAssetKindCodeset, AssetID: project.ID})
	if !errors.Is(err, ErrLLMFailed) {
		t.Fatalf("error = %v", err)
	}
	if len(publisher.requests) != 0 || len(writer.inputs) != 0 {
		t.Fatalf("failure left outputs: publish=%d writer=%d", len(publisher.requests), len(writer.inputs))
	}
}

func TestReverseRequiresFiveEvidenceBackedSectionsBeforeParadigmWrite(t *testing.T) {
	project := Project{ID: uuid.New(), OwnerID: uuid.New(), Name: "example", Description: "overview"}
	publisher, writer := &reverseTestPublisher{}, &reverseTestWriter{}
	reverse := New(reverseTestProjects{project}, reverseTestSpace{files: []SourceFile{{Path: "README.md", Content: "only fact"}}}, publisher, writer, &reverseTestProvider{}, "model")
	err := reverse.Extract(t.Context(), models.ParadigmExtractionJob{ID: uuid.New(), AssetKind: models.ParadigmAssetKindCodeset, AssetID: project.ID})
	if !errors.Is(err, ErrInsufficientEvidence) {
		t.Fatalf("error = %v", err)
	}
	if len(publisher.requests) != 8 || len(writer.inputs) != 0 {
		t.Fatalf("insufficient evidence state: publish=%d writer=%d", len(publisher.requests), len(writer.inputs))
	}
}

func completeFactFiles() []SourceFile {
	return []SourceFile{
		{Path: "README.md", Content: "overview"}, {Path: "internal/service.go", Content: "architecture"}, {Path: "migrations/001.sql", Content: "schema"}, {Path: "api/routes.go", Content: "routes"},
		{Path: "tests/service_test.go", Content: "tests"}, {Path: "Dockerfile", Content: "deploy"}, {Path: "Makefile", Content: "lint"}, {Path: "web/tailwind.config.js", Content: "tokens"},
	}
}

func TestPublishedEvidenceURLsOpenTheActualProjectPage(t *testing.T) {
	projectID := uuid.New()
	root := "/codesets/" + projectID.String()
	if got := evidenceURL(projectID, "图谱/架构社区"); got != root+"/graph" {
		t.Fatal(got)
	}
	if got := evidenceURL(projectID, "项目元数据"); got != root {
		t.Fatal(got)
	}
	file := "docs/A&B + #1.md"
	u, err := url.Parse(evidenceURL(projectID, file))
	if err != nil || u.Path != root+"/space" || u.Query().Get("path") != file {
		t.Fatalf("invalid Space URL %v, %v", u, err)
	}
}
