package generation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

func TestExecuteRunReresolvesCurrentParadigmAndPersistsVisibleMetadata(t *testing.T) {
	db := setupParadigmReferenceOrchestratorDB(t)
	ownerID := uuid.New()
	runID := seedParadigmReferenceGenerationRun(t, db, ownerID)
	paradigmID := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, 'user', '架构章法', '保存请求时的旧正文', CURRENT_TIMESTAMP)`, paradigmID, ownerID).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	if err := db.Exec(`INSERT INTO paradigm_versions (id, paradigm_id, version_no, body_markdown) VALUES (?, ?, 4, '冻结正文')`, uuid.New(), paradigmID).Error; err != nil {
		t.Fatalf("seed paradigm version: %v", err)
	}
	requestConfig, err := json.Marshal(map[string]any{
		"goal": "生成架构说明",
		"paradigm_references": []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   paradigmID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("marshal request config: %v", err)
	}
	if err := db.Model(&models.GenerationRun{}).Where("id = ?", runID).Update("request_config", string(requestConfig)).Error; err != nil {
		t.Fatalf("store request config: %v", err)
	}
	if err := db.Exec(`UPDATE paradigms SET body_markdown = '执行时的当前正文', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, paradigmID).Error; err != nil {
		t.Fatalf("update current paradigm: %v", err)
	}

	provider := &capturingGenerationProvider{}
	orchestrator := NewOrchestratorWithRuntime(db, config.GenerationConfig{DefaultProvider: "deepseek"}, provider, nil, nil)
	if err := orchestrator.ExecuteRun(context.Background(), runID); err != nil {
		t.Fatalf("ExecuteRun: %v", err)
	}
	if !strings.Contains(provider.request.UserPrompt, "## 参照章法") ||
		!strings.Contains(provider.request.UserPrompt, "指导性而非强制") ||
		!strings.Contains(provider.request.UserPrompt, "执行时的当前正文") {
		t.Fatalf("user prompt missing independent current paradigm guidance: %q", provider.request.UserPrompt)
	}
	if strings.Contains(provider.request.UserPrompt, "保存请求时的旧正文") {
		t.Fatalf("user prompt used stale paradigm body: %q", provider.request.UserPrompt)
	}
	if !strings.Contains(provider.request.SystemPrompt, "paradigm-reference context") {
		t.Fatalf("system prompt excludes the newly supplied paradigm context: %q", provider.request.SystemPrompt)
	}

	var stored models.GenerationRun
	if err := db.First(&stored, "id = ?", runID).Error; err != nil {
		t.Fatalf("reload generation run: %v", err)
	}
	if stored.Status != statusSuccess {
		t.Fatalf("status = %q, want success; error=%q", stored.Status, stored.ErrorMessage)
	}
	var contextPlan struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
	}
	if err := json.Unmarshal([]byte(stored.ContextPlan), &contextPlan); err != nil {
		t.Fatalf("decode context plan: %v; raw=%s", err, stored.ContextPlan)
	}
	if len(contextPlan.ResolvedReferences) != 1 {
		t.Fatalf("resolved refs = %+v, want one", contextPlan.ResolvedReferences)
	}
	resolved := contextPlan.ResolvedReferences[0]
	if resolved.ParadigmID != paradigmID || resolved.LatestVersionNo != 4 || resolved.ViaAsset != nil {
		t.Fatalf("resolved ref = %+v, want direct paradigm with latest frozen v4", resolved)
	}
}

func TestExecuteRunPreservesExplicitViaAssetMetadata(t *testing.T) {
	db := setupParadigmReferenceOrchestratorDB(t)
	ownerID := uuid.New()
	runID := seedParadigmReferenceGenerationRun(t, db, ownerID)
	var seededRun models.GenerationRun
	if err := db.First(&seededRun, "id = ?", runID).Error; err != nil {
		t.Fatalf("load seeded run: %v", err)
	}
	paradigmID := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, 'fusion', '项目章法', '沿资产解析的当前正文', CURRENT_TIMESTAMP)`, paradigmID, ownerID).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	if err := db.Exec(`INSERT INTO paradigm_asset_links (id, paradigm_id, asset_kind, asset_id, link_origin) VALUES (?, ?, 'codeset', ?, 'manual')`, uuid.New(), paradigmID, seededRun.ProjectID).Error; err != nil {
		t.Fatalf("seed asset link: %v", err)
	}
	requestConfig, err := json.Marshal(map[string]any{
		"paradigm_references": []paradigmreference.Reference{{
			Kind:      paradigmreference.ReferenceKindAsset,
			AssetKind: models.ParadigmAssetKindCodeset,
			ID:        seededRun.ProjectID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("marshal request config: %v", err)
	}
	if err := db.Model(&models.GenerationRun{}).Where("id = ?", runID).Update("request_config", string(requestConfig)).Error; err != nil {
		t.Fatalf("store request config: %v", err)
	}

	provider := &capturingGenerationProvider{}
	orchestrator := NewOrchestratorWithRuntime(db, config.GenerationConfig{DefaultProvider: "deepseek"}, provider, nil, nil)
	if err := orchestrator.ExecuteRun(context.Background(), runID); err != nil {
		t.Fatalf("ExecuteRun: %v", err)
	}
	if !strings.Contains(provider.request.UserPrompt, "沿资产解析的当前正文") {
		t.Fatalf("asset-linked paradigm body missing from prompt: %q", provider.request.UserPrompt)
	}
	var stored models.GenerationRun
	if err := db.First(&stored, "id = ?", runID).Error; err != nil {
		t.Fatalf("reload generation run: %v", err)
	}
	var contextPlan struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
	}
	if err := json.Unmarshal([]byte(stored.ContextPlan), &contextPlan); err != nil {
		t.Fatalf("decode context plan: %v", err)
	}
	if len(contextPlan.ResolvedReferences) != 1 {
		t.Fatalf("resolved refs = %+v, want one", contextPlan.ResolvedReferences)
	}
	via := contextPlan.ResolvedReferences[0].ViaAsset
	if via == nil || via.AssetKind != models.ParadigmAssetKindCodeset || via.ID != seededRun.ProjectID {
		t.Fatalf("via_asset = %+v, want codeset/%s", via, seededRun.ProjectID)
	}
}

func TestExecuteRunRetainsResolvedReferencesWhenGenerationFails(t *testing.T) {
	db := setupParadigmReferenceOrchestratorDB(t)
	ownerID := uuid.New()
	runID := seedParadigmReferenceGenerationRun(t, db, ownerID)
	paradigmID := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, 'system', '失败仍可见', '当前正文', CURRENT_TIMESTAMP)`, paradigmID, ownerID).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	requestConfig, err := json.Marshal(map[string]any{
		"paradigm_references": []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   paradigmID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("marshal request config: %v", err)
	}
	if err := db.Model(&models.GenerationRun{}).Where("id = ?", runID).Update("request_config", string(requestConfig)).Error; err != nil {
		t.Fatalf("store request config: %v", err)
	}

	wantErr := errors.New("provider unavailable after context preparation")
	orchestrator := NewOrchestratorWithRuntime(
		db,
		config.GenerationConfig{DefaultProvider: "deepseek"},
		&capturingGenerationProvider{err: wantErr},
		nil,
		nil,
	)
	err = orchestrator.ExecuteRun(context.Background(), runID)
	if !errors.Is(err, wantErr) {
		t.Fatalf("ExecuteRun err = %v, want provider error", err)
	}

	var stored models.GenerationRun
	if err := db.First(&stored, "id = ?", runID).Error; err != nil {
		t.Fatalf("reload generation run: %v", err)
	}
	if stored.Status != statusFailed {
		t.Fatalf("status = %q, want failed", stored.Status)
	}
	var contextPlan struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
	}
	if err := json.Unmarshal([]byte(stored.ContextPlan), &contextPlan); err != nil {
		t.Fatalf("decode context plan: %v; raw=%s", err, stored.ContextPlan)
	}
	if len(contextPlan.ResolvedReferences) != 1 || contextPlan.ResolvedReferences[0].ParadigmID != paradigmID {
		t.Fatalf("failed context resolved refs = %+v, want %s", contextPlan.ResolvedReferences, paradigmID)
	}
}

func TestExecuteRunFailsClosedWhenParadigmOwnershipChangesAfterRequest(t *testing.T) {
	db := setupParadigmReferenceOrchestratorDB(t)
	ownerID := uuid.New()
	runID := seedParadigmReferenceGenerationRun(t, db, ownerID)
	paradigmID := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, 'user', '待转移范式', 'secret', CURRENT_TIMESTAMP)`, paradigmID, ownerID).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	requestConfig, err := json.Marshal(map[string]any{
		"paradigm_references": []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   paradigmID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("marshal request config: %v", err)
	}
	if err := db.Model(&models.GenerationRun{}).Where("id = ?", runID).Update("request_config", string(requestConfig)).Error; err != nil {
		t.Fatalf("store request config: %v", err)
	}
	if err := db.Exec(`UPDATE paradigms SET owner_id = ? WHERE id = ?`, uuid.New(), paradigmID).Error; err != nil {
		t.Fatalf("transfer paradigm: %v", err)
	}

	provider := &capturingGenerationProvider{}
	orchestrator := NewOrchestratorWithRuntime(db, config.GenerationConfig{DefaultProvider: "deepseek"}, provider, nil, nil)
	err = orchestrator.ExecuteRun(context.Background(), runID)
	if !errors.Is(err, paradigmreference.ErrReferenceNotFound) {
		t.Fatalf("ExecuteRun err = %v, want ErrReferenceNotFound", err)
	}
	if provider.request.UserPrompt != "" || provider.request.SystemPrompt != "" {
		t.Fatalf("provider called after owner validation failed: %+v", provider.request)
	}
	var stored models.GenerationRun
	if err := db.First(&stored, "id = ?", runID).Error; err != nil {
		t.Fatalf("reload generation run: %v", err)
	}
	if stored.Status != statusFailed {
		t.Fatalf("status = %q, want failed", stored.Status)
	}
}

func TestExecuteRunRejectsParadigmReferencesForRuleBasedRenderer(t *testing.T) {
	db := setupParadigmReferenceOrchestratorDB(t)
	ownerID := uuid.New()
	runID := seedParadigmReferenceGenerationRun(t, db, ownerID)
	paradigmID := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, 'user', '不可伪合参', '必须由 LLM 自然融合', CURRENT_TIMESTAMP)`, paradigmID, ownerID).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	requestConfig, err := json.Marshal(map[string]any{
		"paradigm_references": []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   paradigmID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("marshal request config: %v", err)
	}
	if err := db.Model(&models.GenerationRun{}).Where("id = ?", runID).Updates(map[string]any{
		"request_config": string(requestConfig),
		"model_provider": "rule-based",
	}).Error; err != nil {
		t.Fatalf("configure rule-based run: %v", err)
	}

	orchestrator := NewOrchestratorWithRuntime(db, config.GenerationConfig{}, &capturingGenerationProvider{}, nil, nil)
	err = orchestrator.ExecuteRun(context.Background(), runID)
	if err == nil || !strings.Contains(err.Error(), "require an LLM-backed generation provider") {
		t.Fatalf("ExecuteRun err = %v, want explicit no-fake-fusion failure", err)
	}

	var stored models.GenerationRun
	if err := db.First(&stored, "id = ?", runID).Error; err != nil {
		t.Fatalf("reload generation run: %v", err)
	}
	if stored.Status != statusFailed {
		t.Fatalf("status = %q, want failed", stored.Status)
	}
	var contextPlan struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
	}
	if err := json.Unmarshal([]byte(stored.ContextPlan), &contextPlan); err != nil {
		t.Fatalf("decode context plan: %v", err)
	}
	if len(contextPlan.ResolvedReferences) != 1 || contextPlan.ResolvedReferences[0].ParadigmID != paradigmID {
		t.Fatalf("failed rule-based metadata = %+v", contextPlan.ResolvedReferences)
	}
}

type capturingGenerationProvider struct {
	request CompletionRequest
	err     error
}

func (p *capturingGenerationProvider) Name() string    { return "test-provider" }
func (p *capturingGenerationProvider) Available() bool { return true }
func (p *capturingGenerationProvider) Complete(_ context.Context, request CompletionRequest) (*CompletionResult, error) {
	p.request = request
	if p.err != nil {
		return nil, p.err
	}
	return &CompletionResult{
		Provider:     "deepseek",
		Model:        request.Model,
		Content:      "# 生成结果",
		FinishReason: "stop",
		Meta:         map[string]any{},
	}, nil
}

func setupParadigmReferenceOrchestratorDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("sqlite handle: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)

	statements := []string{
		`CREATE TABLE projects (id text primary key, owner_id text not null, name text, description text, visibility text, source_type text, source_url text, language text, created_at datetime, updated_at datetime, deleted_at datetime)`,
		`CREATE TABLE diagram_sets (id text primary key, owner_id text not null, name text, engine text, source text, description text, source_kind text, visibility text, slug text, latest_version_no integer, created_at datetime, updated_at datetime)`,
		`CREATE TABLE diagram_set_versions (id text primary key, diagram_set_id text not null, version_no integer, title text, system_prompt text, instruction_prompt text, content_schema text, template_body text, theme_config text, validation_rules text, created_at datetime)`,
		`CREATE TABLE jobs (id text primary key, project_id text not null, status text, language text, commit_hash text, analyzer_version text, completed_at datetime, created_at datetime, updated_at datetime)`,
		`CREATE TABLE generation_runs (id text primary key, project_id text not null, requested_by text not null, mode text, target_kind text, status text, diagram_set_id text, diagram_set_version_id text, reference_document_ids text, source_job_id text, source_fingerprint text, model_provider text, model_name text, output_language text, request_config text, context_plan text, error_message text, started_at datetime, completed_at datetime, created_at datetime, updated_at datetime)`,
		`CREATE TABLE generation_context_items (id text, generation_run_id text, session_id text, source_type text, source_key text, title text, score real, payload text, order_no integer, created_at datetime)`,
		`CREATE TABLE generation_artifacts (id text, generation_run_id text, session_id text, project_id text, artifact_type text, engine text, title text, summary text, status text, object_key text, inline_content text, rendered_meta text, preview_text text, version_no integer, parent_artifact_id text, created_by text, created_at datetime, updated_at datetime)`,
		`CREATE TABLE paradigms (id text primary key, owner_id text not null, visibility text not null default 'private', origin text not null, title text not null, body_markdown text not null, updated_at datetime)`,
		`CREATE TABLE paradigm_versions (id text primary key, paradigm_id text not null, version_no integer not null, body_markdown text not null)`,
		`CREATE TABLE paradigm_asset_links (id text primary key, paradigm_id text not null, asset_kind text not null, asset_id text not null, link_origin text not null)`,
	}
	for _, statement := range statements {
		if err := db.Exec(statement).Error; err != nil {
			t.Fatalf("schema: %v", err)
		}
	}
	return db
}

func seedParadigmReferenceGenerationRun(t *testing.T, db *gorm.DB, ownerID uuid.UUID) uuid.UUID {
	t.Helper()
	projectID := uuid.New()
	diagramSetID := uuid.New()
	versionID := uuid.New()
	jobID := uuid.New()
	runID := uuid.New()
	for statement, args := range map[string][]any{
		`INSERT INTO projects (id, owner_id, name, description, visibility, source_type, language) VALUES (?, ?, 'Project', '', 'private', 'git_url', 'go')`:                                                                                                                                                                                                                                                                                 {projectID, ownerID},
		`INSERT INTO diagram_sets (id, owner_id, name, engine, source, source_kind, visibility, latest_version_no) VALUES (?, ?, 'Template', 'markdown', '# source', 'user', 'private', 1)`:                                                                                                                                                                                                                                                  {diagramSetID, ownerID},
		`INSERT INTO diagram_set_versions (id, diagram_set_id, version_no, title, system_prompt, instruction_prompt, content_schema, template_body, theme_config, validation_rules) VALUES (?, ?, 1, 'Architecture', '', 'Write an architecture note', '{}', '# Body', '{}', '{}')`:                                                                                                                                                          {versionID, diagramSetID},
		`INSERT INTO jobs (id, project_id, status, language, commit_hash, analyzer_version) VALUES (?, ?, 'success', 'go', '0123456789abcdef', 'test')`:                                                                                                                                                                                                                                                                                      {jobID, projectID},
		`INSERT INTO generation_runs (id, project_id, requested_by, mode, target_kind, status, diagram_set_id, diagram_set_version_id, reference_document_ids, source_job_id, source_fingerprint, model_provider, model_name, output_language, request_config, context_plan, error_message) VALUES (?, ?, ?, 'document', 'architecture-note', 'running', ?, ?, '[]', ?, '0123456789abcdef', 'deepseek', 'test-model', 'zh', '{}', '{}', '')`: {runID, projectID, ownerID, diagramSetID, versionID, jobID},
	} {
		if err := db.Exec(statement, args...).Error; err != nil {
			t.Fatalf("seed generation fixture: %v", err)
		}
	}
	return runID
}
