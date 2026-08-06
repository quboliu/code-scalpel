package codesetreverse

import (
	"context"
	"errors"
	"fmt"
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
	sections := []string{"定位与理念", "架构章法", "数据与接口章法", "工程惯例", "部署运维章法", "UI·UX 章法", "适用边界"}
	var body strings.Builder
	for _, section := range sections {
		fmt.Fprintf(&body, "## %s\n\n可迁移断言（[证据](/projects/test/space?path=README.md)）。\n\n", section)
	}
	return &generationruntime.CompletionResult{Content: fmt.Sprintf(`{"title":"证据驱动工程","summary":"摘要","applicability":"适用于有明确代码证据的项目","body_markdown":%q}`, body.String())}, nil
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

// TestParadigmParseDerivesApplicabilityFromSection 回归钉子：真实 LLM 常只把适用边界写进
// body 末节、留空顶层 applicability（2026-07-15 apache-couchdb 部署验收实测跳②必败）。
// 与 S5a drafting 同类根治：从末节派生而非硬报错。
func TestParadigmParseDerivesApplicabilityFromSection(t *testing.T) {
	got := sectionBody("## 定位与理念\n以事实为锚。（[证据](/x)）\n\n## 适用边界\n适合中型服务端单体，不适合前端。", "适用边界")
	if got != "适合中型服务端单体，不适合前端。" {
		t.Fatalf("sectionBody derived = %q", got)
	}
	if sectionBody("## 定位与理念\n无末节", "适用边界") != "" {
		t.Fatal("missing section should return empty")
	}
}
