package paradigm

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

type draftFakeProvider struct {
	available bool
	content   string
	err       error
	requests  []generationruntime.CompletionRequest
}

func (p *draftFakeProvider) Name() string    { return "draft-fake" }
func (p *draftFakeProvider) Available() bool { return p != nil && p.available }
func (p *draftFakeProvider) Complete(_ context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	p.requests = append(p.requests, req)
	if p.err != nil {
		return nil, p.err
	}
	return &generationruntime.CompletionResult{Content: p.content, Model: "draft-fake-model"}, nil
}

func TestCreateDraftUsesOwnedSourceOrIntentWithoutPersistence(t *testing.T) {
	db, service := newTestService(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertDraftDocument(t, db, documentID, ownerID, "源文章", "# 源文章\n\n正文内容")
	provider := &draftFakeProvider{available: true, content: validDraftJSON(models.ParadigmTargetKindDocument)}
	service.WithCompletionProvider(provider, "configured-model")

	fromSource, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{
		TargetKind: models.ParadigmTargetKindDocument,
		SourceAssetRefs: []DraftAssetReference{{
			AssetKind: models.ParadigmAssetKindDocument, ID: documentID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("CreateDraft source: %v", err)
	}
	if fromSource.Title != "草稿范式" || fromSource.Engine != nil {
		t.Fatalf("source draft = %#v", fromSource)
	}
	if len(provider.requests) != 1 || !strings.Contains(provider.requests[0].UserPrompt, "正文内容") {
		t.Fatalf("draft prompt did not include source body: %#v", provider.requests)
	}

	fromIntent, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{
		TargetKind: models.ParadigmTargetKindDocument,
		Intent:     "想要一篇论证紧凑的技术文章",
	})
	if err != nil {
		t.Fatalf("CreateDraft intent: %v", err)
	}
	if fromIntent.BodyMarkdown == "" || len(provider.requests) != 2 || !strings.Contains(provider.requests[1].UserPrompt, "论证紧凑") {
		t.Fatalf("intent draft/prompt = %#v requests=%#v", fromIntent, provider.requests)
	}

	var count int64
	if err := db.Model(&models.Paradigm{}).Count(&count).Error; err != nil {
		t.Fatalf("count paradigms: %v", err)
	}
	if count != 0 {
		t.Fatalf("draft persisted %d paradigms, want 0", count)
	}
}

func TestCreateDraftUsesCodesetProfileSummary(t *testing.T) {
	db, service := newTestService(t)
	ownerID, projectID, revisionID := uuid.New(), uuid.New(), uuid.New()
	if err := db.Exec("INSERT INTO projects (id, owner_id, name, description, language) VALUES (?, ?, ?, ?, ?)", projectID, ownerID, "代码库", "不应优先使用", "Go").Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	if err := db.Exec("INSERT INTO project_space_revisions (id, content_text) VALUES (?, ?)", revisionID, "# 项目画像\n\n契约先行的服务边界。").Error; err != nil {
		t.Fatalf("insert profile revision: %v", err)
	}
	if err := db.Exec("INSERT INTO project_space_profile_groups (project_id, zh_revision_id) VALUES (?, ?)", projectID, revisionID).Error; err != nil {
		t.Fatalf("insert profile group: %v", err)
	}
	provider := &draftFakeProvider{available: true, content: validDraftJSON(models.ParadigmTargetKindCodeset)}
	service.WithCompletionProvider(provider, "model")
	if _, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{
		TargetKind:      models.ParadigmTargetKindCodeset,
		SourceAssetRefs: []DraftAssetReference{{AssetKind: models.ParadigmAssetKindCodeset, ID: projectID.String()}},
	}); err != nil {
		t.Fatalf("CreateDraft codeset: %v", err)
	}
	if len(provider.requests) != 1 || !strings.Contains(provider.requests[0].UserPrompt, "契约先行") || strings.Contains(provider.requests[0].UserPrompt, "不应优先使用") {
		t.Fatalf("codeset prompt does not prefer profile: %#v", provider.requests)
	}
}

func TestCreateDraftRejectsCrossOwnerAndInheritsDiagramEngine(t *testing.T) {
	db, service := newTestService(t)
	ownerID, otherOwnerID := uuid.New(), uuid.New()
	foreignDocumentID := uuid.New()
	insertDraftDocument(t, db, foreignDocumentID, otherOwnerID, "他人的文章", "秘密正文")
	provider := &draftFakeProvider{available: true, content: validDraftJSON(models.ParadigmTargetKindDiagram)}
	service.WithCompletionProvider(provider, "model")

	_, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{
		TargetKind:      models.ParadigmTargetKindDocument,
		SourceAssetRefs: []DraftAssetReference{{AssetKind: models.ParadigmAssetKindDocument, ID: foreignDocumentID.String()}},
	})
	if !errors.Is(err, ErrAssetNotFound) {
		t.Fatalf("cross-owner source error = %v, want ErrAssetNotFound", err)
	}
	if len(provider.requests) != 0 {
		t.Fatalf("cross-owner source reached LLM: %#v", provider.requests)
	}

	diagramID := uuid.New()
	insertDraftDiagram(t, db, diagramID, ownerID, "系统图", "flowchart LR\nA-->B", "mermaid")
	draft, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{
		TargetKind:      models.ParadigmTargetKindDiagram,
		SourceAssetRefs: []DraftAssetReference{{AssetKind: models.ParadigmAssetKindDiagram, ID: diagramID.String()}},
	})
	if err != nil {
		t.Fatalf("CreateDraft diagram: %v", err)
	}
	if draft.Engine == nil || *draft.Engine != "mermaid" {
		t.Fatalf("inherited engine = %#v, want mermaid", draft.Engine)
	}
}

func TestCreateDraftFailsClosedForUnavailableOrMalformedLLM(t *testing.T) {
	_, service := newTestService(t)
	ownerID := uuid.New()
	service.WithCompletionProvider(&draftFakeProvider{}, "model")
	if _, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{TargetKind: models.ParadigmTargetKindDocument, Intent: "起草"}); !errors.Is(err, ErrDraftLLMUnavailable) {
		t.Fatalf("unavailable error = %v", err)
	}
	service.WithCompletionProvider(&draftFakeProvider{available: true, content: `{"title":"only"}`}, "model")
	if _, err := service.CreateDraft(t.Context(), ownerID, CreateParadigmDraftRequest{TargetKind: models.ParadigmTargetKindDocument, Intent: "起草"}); !errors.Is(err, ErrInvalidDraftOutput) {
		t.Fatalf("malformed output error = %v", err)
	}
}

func TestCreateFusionDraftUnionsLinksAndRejectsOwnerOrKindMismatch(t *testing.T) {
	db, service := newTestService(t)
	ownerID, otherOwnerID := uuid.New(), uuid.New()
	provider := &draftFakeProvider{available: true, content: validDraftJSON(models.ParadigmTargetKindDocument)}
	service.WithCompletionProvider(provider, "model")
	first := seedParadigm(t, db, ownerID, models.ParadigmTargetKindDocument, models.ParadigmOriginUser, "第一份", "## 立意与视角\nA")
	second := seedParadigm(t, db, ownerID, models.ParadigmTargetKindDocument, models.ParadigmOriginUser, "第二份", "## 立意与视角\nB")
	foreign := seedParadigm(t, db, otherOwnerID, models.ParadigmTargetKindDocument, models.ParadigmOriginUser, "他人的", "秘密")
	documentID, diagramID := uuid.New(), uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, documentID, ownerID)
	insertAsset(t, db, models.ParadigmAssetKindDiagram, diagramID, ownerID)
	for _, link := range []struct {
		paradigmID uuid.UUID
		kind       models.ParadigmAssetKind
		assetID    uuid.UUID
	}{{first.ID, models.ParadigmAssetKindDocument, documentID}, {first.ID, models.ParadigmAssetKindDiagram, diagramID}, {second.ID, models.ParadigmAssetKindDocument, documentID}} {
		if err := db.Create(&models.ParadigmAssetLink{ID: uuid.New(), ParadigmID: link.paradigmID, AssetKind: link.kind, AssetID: link.assetID, LinkOrigin: models.ParadigmLinkOriginManual, CreatedBy: ownerID}).Error; err != nil {
			t.Fatalf("seed link: %v", err)
		}
	}

	draft, err := service.CreateFusionDraft(t.Context(), ownerID, CreateFusionDraftRequest{ParadigmIDs: []string{first.ID.String(), second.ID.String()}})
	if err != nil {
		t.Fatalf("CreateFusionDraft: %v", err)
	}
	if got, want := len(draft.InheritedAssetLinks), 2; got != want {
		t.Fatalf("inherited link count = %d, want %d: %#v", got, want, draft.InheritedAssetLinks)
	}
	if got, want := draft.SourceParadigmIDs, []string{first.ID.String(), second.ID.String()}; strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("source ids = %#v, want %#v", got, want)
	}
	if _, err := service.CreateFusionDraft(t.Context(), ownerID, CreateFusionDraftRequest{ParadigmIDs: []string{first.ID.String(), foreign.ID.String()}}); !errors.Is(err, ErrParadigmNotFound) {
		t.Fatalf("cross-owner fusion error = %v", err)
	}
	different := seedParadigm(t, db, ownerID, models.ParadigmTargetKindCodeset, models.ParadigmOriginUser, "代码", "body")
	if _, err := service.CreateFusionDraft(t.Context(), ownerID, CreateFusionDraftRequest{ParadigmIDs: []string{first.ID.String(), different.ID.String()}}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("different kind fusion error = %v", err)
	}
}

func TestCreateParadigmFusionMetadataBulkLinksAndTransaction(t *testing.T) {
	db, service := newTestService(t)
	ownerID, otherOwnerID := uuid.New(), uuid.New()
	firstSource := seedParadigm(t, db, ownerID, models.ParadigmTargetKindDocument, models.ParadigmOriginUser, "源一", "body")
	secondSource := seedParadigm(t, db, ownerID, models.ParadigmTargetKindDocument, models.ParadigmOriginUser, "源二", "body")
	documentID, diagramID := uuid.New(), uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, documentID, ownerID)
	insertAsset(t, db, models.ParadigmAssetKindDiagram, diagramID, ownerID)

	created, err := service.CreateParadigm(t.Context(), ownerID, CreateParadigmRequest{
		TargetKind: models.ParadigmTargetKindDocument, Origin: models.ParadigmOriginFusion, Title: "融合范式",
		SourceParadigmIDs: []string{firstSource.ID.String(), secondSource.ID.String()},
		AssetLinks: []CreateParadigmAssetLinkRequest{
			{AssetKind: models.ParadigmAssetKindDocument, ID: documentID.String(), LinkOrigin: models.ParadigmLinkOriginFusionInherit},
			{AssetKind: models.ParadigmAssetKindDiagram, ID: diagramID.String(), LinkOrigin: models.ParadigmLinkOriginFusionInherit},
			{AssetKind: models.ParadigmAssetKindDocument, ID: documentID.String(), LinkOrigin: models.ParadigmLinkOriginFusionInherit},
		},
	})
	if err != nil {
		t.Fatalf("CreateParadigm fusion: %v", err)
	}
	if created.Origin != models.ParadigmOriginFusion {
		t.Fatalf("origin = %q", created.Origin)
	}
	var meta map[string][]string
	if err := json.Unmarshal([]byte(created.SourceMeta), &meta); err != nil {
		t.Fatalf("decode source_meta: %v", err)
	}
	if got := meta["source_paradigm_ids"]; strings.Join(got, ",") != firstSource.ID.String()+","+secondSource.ID.String() {
		t.Fatalf("source_meta = %#v", meta)
	}
	links, err := service.ListLinksByParadigm(t.Context(), ownerID, created.ID)
	if err != nil || len(links) != 2 {
		t.Fatalf("bulk links = %#v err=%v", links, err)
	}

	foreignAssetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, foreignAssetID, otherOwnerID)
	_, err = service.CreateParadigm(t.Context(), ownerID, CreateParadigmRequest{
		TargetKind: models.ParadigmTargetKindDocument, Title: "必须回滚",
		AssetLinks: []CreateParadigmAssetLinkRequest{
			{AssetKind: models.ParadigmAssetKindDocument, ID: documentID.String()},
			{AssetKind: models.ParadigmAssetKindDocument, ID: foreignAssetID.String()},
		},
	})
	if !errors.Is(err, ErrAssetNotFound) {
		t.Fatalf("transaction owner error = %v", err)
	}
	var rows []models.Paradigm
	if err := db.Where("title = ?", "必须回滚").Find(&rows).Error; err != nil {
		t.Fatalf("find rolled back paradigm: %v", err)
	}
	if len(rows) != 0 {
		t.Fatalf("transaction retained paradigms: %#v", rows)
	}
}

func TestCreateParadigmRejectsSystemAndAuto(t *testing.T) {
	db, service := newTestService(t)
	ownerID := uuid.New()
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, assetID, ownerID)
	if _, err := service.CreateParadigm(t.Context(), ownerID, CreateParadigmRequest{TargetKind: models.ParadigmTargetKindDocument, Origin: models.ParadigmOriginSystem, Title: "伪造系统"}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("system origin error = %v", err)
	}
	if _, err := service.CreateParadigm(t.Context(), ownerID, CreateParadigmRequest{
		TargetKind: models.ParadigmTargetKindDocument, Title: "伪造自动链",
		AssetLinks: []CreateParadigmAssetLinkRequest{{AssetKind: models.ParadigmAssetKindDocument, ID: assetID.String(), LinkOrigin: models.ParadigmLinkOriginAuto}},
	}); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("auto link error = %v", err)
	}
}

func insertDraftDocument(t *testing.T, db *gorm.DB, id, ownerID uuid.UUID, title, markdown string) {
	t.Helper()
	if err := db.Exec("INSERT INTO documents (id, owner_id, title, markdown, content) VALUES (?, ?, ?, ?, '')", id, ownerID, title, markdown).Error; err != nil {
		t.Fatalf("insert draft document: %v", err)
	}
}

func insertDraftDiagram(t *testing.T, db *gorm.DB, id, ownerID uuid.UUID, name, source, engine string) {
	t.Helper()
	if err := db.Exec("INSERT INTO diagram_sets (id, owner_id, name, source, engine) VALUES (?, ?, ?, ?, ?)", id, ownerID, name, source, engine).Error; err != nil {
		t.Fatalf("insert draft diagram: %v", err)
	}
}

// TestParseDraftDerivesApplicabilityFromSection 回归钉子：真实 LLM 常只把适用边界写进
// body 的「适用边界」小节、留空顶层 applicability 字段（2026-07-15 部署验收实测必败）。
// 解析器必须从末节派生，而非硬报错。
func TestParseDraftDerivesApplicabilityFromSection(t *testing.T) {
	sections := draftSections(models.ParadigmTargetKindDocument)
	var body strings.Builder
	for i, section := range sections {
		body.WriteString("## ")
		body.WriteString(section)
		if i == len(sections)-1 {
			body.WriteString("\n适合工程复盘，不适合抒情。\n\n")
		} else {
			body.WriteString("\n内容\n\n")
		}
	}
	// 顶层 applicability 故意留空，模拟真实模型输出
	raw, _ := json.Marshal(draftOutput{Title: "证据驱动写作", Summary: "摘要", BodyMarkdown: strings.TrimSpace(body.String()), Applicability: ""})
	out, err := parseDraftOutput(string(raw), sections)
	if err != nil {
		t.Fatalf("parseDraftOutput should derive applicability, got err: %v", err)
	}
	if out.Applicability != "适合工程复盘，不适合抒情。" {
		t.Fatalf("derived applicability = %q", out.Applicability)
	}
}

func validDraftJSON(kind models.ParadigmTargetKind) string {
	var body strings.Builder
	for _, section := range draftSections(kind) {
		body.WriteString("## ")
		body.WriteString(section)
		body.WriteString("\n内容\n\n")
	}
	encoded, _ := json.Marshal(draftOutput{Title: "草稿范式", Summary: "摘要", BodyMarkdown: strings.TrimSpace(body.String()), Applicability: "适用范围"})
	return string(encoded)
}
