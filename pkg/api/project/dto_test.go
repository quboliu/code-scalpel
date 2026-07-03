package project

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/gin-gonic/gin/binding"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// TestCreateProjectRequestLanguageValidation 断言项目创建（POST /projects）的 language
// oneof 校验：language 为 omitempty，空值与六语言 + typescript 均接受，javascript / 其它
// 非法值被拒绝。使 TypeScript 项目能带正确 language 标签创建，成为一等公民。
func TestCreateProjectRequestLanguageValidation(t *testing.T) {
	base := func(lang string) CreateProjectRequest {
		return CreateProjectRequest{
			Name:       "demo",
			Visibility: "private",
			SourceType: "zip_upload",
			Language:   lang,
		}
	}

	accepted := []string{"", "go", "java", "python", "c", "cpp", "rust", "typescript"}
	for _, lang := range accepted {
		req := base(lang)
		if err := binding.Validator.ValidateStruct(&req); err != nil {
			t.Errorf("language %q 应被接受，却返回错误: %v", lang, err)
		}
	}

	rejected := []string{"javascript", "ruby"}
	for _, lang := range rejected {
		req := base(lang)
		if err := binding.Validator.ValidateStruct(&req); err == nil {
			t.Errorf("language %q 应被拒绝，校验却通过", lang)
		}
	}
}

func TestProjectResponseIncludesFacetShape(t *testing.T) {
	now := time.Date(2026, 6, 27, 3, 4, 5, 0, time.UTC)
	analyzedAt := now.Add(time.Hour)
	project := &models.Project{
		ID:         uuid.New(),
		OwnerID:    uuid.New(),
		Name:       "gin",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		SourceURL:  "https://github.com/gin-gonic/gin",
		Language:   "go",
		CreatedAt:  now,
		UpdatedAt:  now,
	}

	resp := ToResponseWithMetadata(project, ProjectListMetadata{
		AnalysisStatus: "analyzed",
		AnalyzedAt:     &analyzedAt,
		Stats:          ProjectStatsResponse{EntitiesTotal: 10, Functions: 7, Files: 2, Calls: 20},
		FileCount:      2,
		Languages:      map[string]int{"go": 2},
		Frameworks:     []ProjectFrameworkResponse{{Name: "gin", EntityCount: 3}},
		HasTests:       true,
		TestFileCount:  1,
		Host:           "github.com",
		Architecture:   ProjectArchitectureResponse{EntryPointCount: 1},
	})

	raw, err := json.Marshal(resp)
	if err != nil {
		t.Fatalf("marshal response: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	for _, key := range []string{"analysis_status", "analyzed_at", "stats", "file_count", "languages", "frameworks", "has_tests", "test_file_count", "host", "architecture"} {
		if _, ok := got[key]; !ok {
			t.Fatalf("response missing key %q in %s", key, raw)
		}
	}
	if got["analysis_status"] != "analyzed" || got["host"] != "github.com" {
		t.Fatalf("response metadata = %#v, want analyzed github.com", got)
	}
}

func TestProjectResponseDoesNotExposeRuntimeLanguageLabels(t *testing.T) {
	now := time.Date(2026, 7, 3, 8, 39, 0, 0, time.UTC)
	project := &models.Project{
		ID:         uuid.New(),
		OwnerID:    uuid.New(),
		Name:       "seed-batch",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
		Language:   "polyglot",
		CreatedAt:  now,
		UpdatedAt:  now,
	}

	resp := ToResponseWithMetadata(project, ProjectListMetadata{
		Languages: map[string]int{"python": 2, "go": 5},
	})
	if resp.Language != "go" {
		t.Fatalf("language = %q, want dominant source language go", resp.Language)
	}

	resp = ToResponseWithMetadata(project, ProjectListMetadata{})
	if resp.Language != "" {
		t.Fatalf("language = %q, want empty when only runtime label is present", resp.Language)
	}
}
