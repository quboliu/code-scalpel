package paradigmextraction

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

type fakeCompletionProvider struct {
	available bool
	content   string
	err       error
	calls     int
	requests  []generationruntime.CompletionRequest
}

func (f *fakeCompletionProvider) Name() string    { return "fake-extraction" }
func (f *fakeCompletionProvider) Available() bool { return f != nil && f.available }
func (f *fakeCompletionProvider) Complete(_ context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	f.calls++
	f.requests = append(f.requests, req)
	if f.err != nil {
		return nil, f.err
	}
	return &generationruntime.CompletionResult{
		Provider: "fake-extraction",
		Model:    "fake-model",
		Content:  f.content,
	}, nil
}

func TestExtractorCreatesDocumentParadigmAndAutoLink(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "证据驱动文章", "# 总述\n\n先列证据，再下结论。")
	evidenceURL := "/documents/" + documentID.String()
	provider := &fakeCompletionProvider{available: true, content: validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "证据先行写作")}
	extractor := NewExtractor(db, provider, "requested-model")
	job := processingJob(models.ParadigmAssetKindDocument, documentID)

	if err := extractor.Extract(context.Background(), job); err != nil {
		t.Fatalf("Extract: %v", err)
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls = %d, want 1", provider.calls)
	}
	if provider.requests[0].Temperature != 0.2 || provider.requests[0].MaxTokens != 6000 {
		t.Fatalf("completion request = %#v", provider.requests[0])
	}

	var paradigm models.Paradigm
	if err := db.First(&paradigm).Error; err != nil {
		t.Fatalf("load paradigm: %v", err)
	}
	if paradigm.OwnerID != ownerID || paradigm.Origin != models.ParadigmOriginSystem || paradigm.TargetKind != models.ParadigmTargetKindDocument {
		t.Fatalf("system paradigm identity = %#v", paradigm)
	}
	if paradigm.Visibility != models.ParadigmVisibilityPrivate || paradigm.UserEdited || paradigm.Engine != nil {
		t.Fatalf("system paradigm fixed fields = %#v", paradigm)
	}
	if !strings.Contains(paradigm.BodyMarkdown, "target_kind: document") ||
		!strings.Contains(paradigm.BodyMarkdown, "source_assets: [\"document:"+documentID.String()+"\"]") ||
		!strings.Contains(paradigm.BodyMarkdown, "## 适用边界") {
		t.Fatalf("body markdown missing deterministic shell:\n%s", paradigm.BodyMarkdown)
	}
	var meta map[string]any
	if err := json.Unmarshal([]byte(paradigm.SourceMeta), &meta); err != nil {
		t.Fatalf("source_meta: %v", err)
	}
	if meta["extraction_job_id"] != job.ID.String() || meta["model"] != "fake-model" {
		t.Fatalf("source_meta provenance = %#v", meta)
	}
	if _, ok := meta["reverse_design"].(map[string]any); !ok {
		t.Fatalf("source_meta reverse_design = %#v", meta["reverse_design"])
	}

	var link models.ParadigmAssetLink
	if err := db.First(&link).Error; err != nil {
		t.Fatalf("load auto link: %v", err)
	}
	if link.ParadigmID != paradigm.ID || link.AssetKind != models.ParadigmAssetKindDocument || link.AssetID != documentID || link.LinkOrigin != models.ParadigmLinkOriginAuto {
		t.Fatalf("auto link = %#v", link)
	}
	assertTableCount(t, db, "paradigm_versions", 0)
}

func TestExtractorCreatesEngineBoundDiagramParadigm(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	diagramID := uuid.New()
	insertExtractionDiagram(t, db, diagramID, ownerID, "系统关系图", "mermaid", "flowchart LR\nA-->B")
	evidenceURL := "/diagram-sets/" + diagramID.String()
	provider := &fakeCompletionProvider{available: true, content: validExtractionJSON(t, models.ParadigmAssetKindDiagram, evidenceURL, "分层流向图")}

	if err := NewExtractor(db, provider, "").Extract(context.Background(), processingJob(models.ParadigmAssetKindDiagram, diagramID)); err != nil {
		t.Fatalf("Extract diagram: %v", err)
	}
	var paradigm models.Paradigm
	if err := db.First(&paradigm).Error; err != nil {
		t.Fatal(err)
	}
	if paradigm.Engine == nil || *paradigm.Engine != "mermaid" || paradigm.TargetKind != models.ParadigmTargetKindDiagram {
		t.Fatalf("diagram engine boundary = %#v", paradigm)
	}
	if !strings.Contains(paradigm.BodyMarkdown, "engine: \"mermaid\"") || !strings.Contains(paradigm.BodyMarkdown, "## 引擎能力边界") {
		t.Fatalf("diagram markdown = %s", paradigm.BodyMarkdown)
	}
}

func TestExtractorInvalidOutputFailsClosed(t *testing.T) {
	tests := []struct {
		name    string
		content func(t *testing.T, evidenceURL string) string
	}{
		{name: "invalid json", content: func(*testing.T, string) string { return "not-json" }},
		{name: "unknown field", content: func(t *testing.T, evidenceURL string) string {
			var payload map[string]any
			if err := json.Unmarshal([]byte(validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "x")), &payload); err != nil {
				t.Fatal(err)
			}
			payload["unexpected"] = true
			encoded, _ := json.Marshal(payload)
			return string(encoded)
		}},
		{name: "missing section", content: func(t *testing.T, evidenceURL string) string {
			return strings.Replace(validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "x"), "## 语言风格", "### 语言风格", 1)
		}},
		{name: "missing evidence", content: func(t *testing.T, evidenceURL string) string {
			return strings.Replace(validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "x"), "[证据]("+evidenceURL+")", "无证据", 1)
		}},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			db := newExtractionTestDB(t)
			ownerID := uuid.New()
			documentID := uuid.New()
			insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
			provider := &fakeCompletionProvider{
				available: true,
				content:   tc.content(t, "/documents/"+documentID.String()),
			}
			err := NewExtractor(db, provider, "model").Extract(context.Background(), processingJob(models.ParadigmAssetKindDocument, documentID))
			if !errors.Is(err, ErrInvalidLLMOutput) {
				t.Fatalf("error = %v, want ErrInvalidLLMOutput", err)
			}
			assertNoParadigmHalfProduct(t, db)
		})
	}
}

func TestExtractorRefreshFreezesOldBodyBeforeUpdate(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
	evidenceURL := "/documents/" + documentID.String()
	provider := &fakeCompletionProvider{available: true, content: validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "v1 范式")}
	extractor := NewExtractor(db, provider, "model")
	if err := extractor.Extract(context.Background(), processingJob(models.ParadigmAssetKindDocument, documentID)); err != nil {
		t.Fatalf("first extract: %v", err)
	}
	var before models.Paradigm
	if err := db.First(&before).Error; err != nil {
		t.Fatal(err)
	}
	provider.content = validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "v2 范式")
	if err := extractor.Extract(context.Background(), processingJob(models.ParadigmAssetKindDocument, documentID)); err != nil {
		t.Fatalf("refresh extract: %v", err)
	}

	var after models.Paradigm
	if err := db.First(&after, "id = ?", before.ID).Error; err != nil {
		t.Fatal(err)
	}
	if after.Title != "v2 范式" || after.BodyMarkdown == before.BodyMarkdown || after.UserEdited {
		t.Fatalf("refreshed paradigm = %#v", after)
	}
	var versions []models.ParadigmVersion
	if err := db.Order("version_no ASC").Find(&versions).Error; err != nil {
		t.Fatal(err)
	}
	if len(versions) != 1 || versions[0].VersionNo != 1 || versions[0].BodyMarkdown != before.BodyMarkdown || versions[0].CreatedBy != ownerID {
		t.Fatalf("frozen versions = %#v", versions)
	}
	assertTableCount(t, db, "paradigms", 1)
	assertTableCount(t, db, "paradigm_asset_links", 1)
}

func TestExtractorSameJobIsPersistenceIdempotent(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
	provider := &fakeCompletionProvider{
		available: true,
		content:   validExtractionJSON(t, models.ParadigmAssetKindDocument, "/documents/"+documentID.String(), "idempotent"),
	}
	extractor := NewExtractor(db, provider, "model")
	job := processingJob(models.ParadigmAssetKindDocument, documentID)
	if err := extractor.Extract(context.Background(), job); err != nil {
		t.Fatalf("first extract: %v", err)
	}
	if err := extractor.Extract(context.Background(), job); err != nil {
		t.Fatalf("replayed extract: %v", err)
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls = %d, want 1 for replayed job", provider.calls)
	}
	assertTableCount(t, db, "paradigms", 1)
	assertTableCount(t, db, "paradigm_asset_links", 1)
	assertTableCount(t, db, "paradigm_versions", 0)
}

func TestExtractorDoesNotOverwriteManuallyLinkedSystemParadigm(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
	manual := seedSystemParadigmLinkWithOrigin(
		t, db, ownerID, models.ParadigmAssetKindDocument, documentID, false, models.ParadigmLinkOriginManual,
	)
	manualBody := manual.BodyMarkdown
	provider := &fakeCompletionProvider{
		available: true,
		content:   validExtractionJSON(t, models.ParadigmAssetKindDocument, "/documents/"+documentID.String(), "asset-owned system"),
	}

	if err := NewExtractor(db, provider, "model").Extract(context.Background(), processingJob(models.ParadigmAssetKindDocument, documentID)); err != nil {
		t.Fatalf("Extract: %v", err)
	}
	var unchanged models.Paradigm
	if err := db.First(&unchanged, "id = ?", manual.ID).Error; err != nil {
		t.Fatal(err)
	}
	if unchanged.BodyMarkdown != manualBody {
		t.Fatalf("manually linked system paradigm was overwritten: %q", unchanged.BodyMarkdown)
	}
	assertTableCount(t, db, "paradigms", 2)
	assertTableCount(t, db, "paradigm_asset_links", 2)
	var autoLink models.ParadigmAssetLink
	if err := db.Where("asset_id = ? AND link_origin = ?", documentID, models.ParadigmLinkOriginAuto).First(&autoLink).Error; err != nil {
		t.Fatalf("load pipeline auto link: %v", err)
	}
	if autoLink.ParadigmID == manual.ID {
		t.Fatal("pipeline reused the manually linked system paradigm")
	}
}

func TestExtractorSkipsUserEditedBeforeCallingLLM(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
	seedSystemParadigmLink(t, db, ownerID, models.ParadigmAssetKindDocument, documentID, true)
	provider := &fakeCompletionProvider{available: true, content: "should not be used"}

	err := NewExtractor(db, provider, "model").Extract(context.Background(), processingJob(models.ParadigmAssetKindDocument, documentID))
	if !errors.Is(err, ErrSkippedUserEdited) {
		t.Fatalf("error = %v, want ErrSkippedUserEdited", err)
	}
	if provider.calls != 0 {
		t.Fatalf("provider calls = %d, want 0", provider.calls)
	}
	assertTableCount(t, db, "paradigm_versions", 0)
}

func TestExtractorRejectsChangedAssetWithoutWriting(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# before")
	evidenceURL := "/documents/" + documentID.String()
	provider := &fakeCompletionProvider{available: true}
	provider.content = validExtractionJSON(t, models.ParadigmAssetKindDocument, evidenceURL, "x")
	extractor := NewExtractor(db, &mutatingProvider{
		fakeCompletionProvider: provider,
		mutate:                 func() { _ = db.Exec("UPDATE documents SET markdown = ? WHERE id = ?", "# after", documentID).Error },
	}, "model")

	if err := extractor.Extract(context.Background(), processingJob(models.ParadigmAssetKindDocument, documentID)); err == nil || !strings.Contains(err.Error(), "asset changed") {
		t.Fatalf("error = %v, want asset changed", err)
	}
	assertNoParadigmHalfProduct(t, db)
}

type mutatingProvider struct {
	*fakeCompletionProvider
	mutate func()
}

func (m *mutatingProvider) Complete(ctx context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	result, err := m.fakeCompletionProvider.Complete(ctx, req)
	if m.mutate != nil {
		m.mutate()
	}
	return result, err
}

func TestQueueDeduplicatesRevivesAndTracksAttempts(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	ctx := context.Background()
	documentID := uuid.New()

	if err := q.Enqueue(ctx, models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatal(err)
	}
	if err := q.Enqueue(ctx, models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatal(err)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 1)
	jobs, err := q.Dequeue(ctx, 4)
	if err != nil || len(jobs) != 1 || jobs[0].Status != models.ParadigmExtractionJobProcessing || jobs[0].Attempts != 1 {
		t.Fatalf("first dequeue = %#v err %v", jobs, err)
	}
	if err := q.MarkFailed(ctx, jobs[0].ID, errors.New("classified failure")); err != nil {
		t.Fatal(err)
	}
	if err := q.Enqueue(ctx, models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatal(err)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 1)
	jobs, err = q.Dequeue(ctx, 1)
	if err != nil || len(jobs) != 1 || jobs[0].Attempts != 2 || jobs[0].Error != "" {
		t.Fatalf("retry dequeue = %#v err %v", jobs, err)
	}
	if err := q.MarkSuccess(ctx, jobs[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := q.Enqueue(ctx, models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatal(err)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 2)
	if err := q.Enqueue(ctx, models.ParadigmAssetKindCodeset, uuid.New()); err != nil {
		t.Fatalf("codeset enqueue error = %v", err)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 3)
}

func TestQueueSuppressesOnlyPipelineOwnedReadyChain(t *testing.T) {
	tests := []struct {
		name       string
		origin     models.ParadigmOrigin
		linkOrigin models.ParadigmLinkOrigin
		wantJobs   int64
	}{
		{
			name:       "system auto suppresses",
			origin:     models.ParadigmOriginSystem,
			linkOrigin: models.ParadigmLinkOriginAuto,
			wantJobs:   0,
		},
		{
			name:       "system manual does not suppress",
			origin:     models.ParadigmOriginSystem,
			linkOrigin: models.ParadigmLinkOriginManual,
			wantJobs:   1,
		},
		{
			name:       "user auto does not suppress",
			origin:     models.ParadigmOriginUser,
			linkOrigin: models.ParadigmLinkOriginAuto,
			wantJobs:   1,
		},
		{
			name:       "fusion auto does not suppress",
			origin:     models.ParadigmOriginFusion,
			linkOrigin: models.ParadigmLinkOriginAuto,
			wantJobs:   1,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			db := newExtractionTestDB(t)
			ownerID := uuid.New()
			documentID := uuid.New()
			insertExtractionDocument(t, db, documentID, ownerID, "document", strings.Repeat("文", 200))
			seedParadigmLinkWithOrigins(
				t, db, ownerID, models.ParadigmAssetKindDocument, documentID, tc.origin, tc.linkOrigin,
			)

			if err := NewQueue(db).Enqueue(context.Background(), models.ParadigmAssetKindDocument, documentID); err != nil {
				t.Fatal(err)
			}
			assertTableCount(t, db, "paradigm_extraction_jobs", tc.wantJobs)
		})
	}
}

func TestQueueRecoversStaleProcessingLease(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	base := time.Date(2026, 7, 15, 12, 0, 0, 0, time.UTC)
	q.now = func() time.Time { return base }
	id := uuid.New()
	if err := q.Enqueue(context.Background(), models.ParadigmAssetKindDiagram, id); err != nil {
		t.Fatal(err)
	}
	jobs, err := q.Dequeue(context.Background(), 1)
	if err != nil || len(jobs) != 1 {
		t.Fatalf("dequeue = %#v err %v", jobs, err)
	}
	base = base.Add(10 * time.Minute)
	count, err := q.RecoverStale(context.Background(), 5*time.Minute)
	if err != nil || count != 1 {
		t.Fatalf("recover count = %d err %v", count, err)
	}
	var job models.ParadigmExtractionJob
	if err := db.First(&job, "id = ?", jobs[0].ID).Error; err != nil {
		t.Fatal(err)
	}
	if job.Status != models.ParadigmExtractionJobPending {
		t.Fatalf("status = %q, want pending", job.Status)
	}
}

func TestBackfillPrioritizesNeverAttemptedAssetsAndSkipsReadyAssets(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	ctx := context.Background()
	ownerID := uuid.New()
	firstID := uuid.MustParse("00000000-0000-0000-0000-000000000001")
	secondID := uuid.MustParse("00000000-0000-0000-0000-000000000002")
	readyID := uuid.MustParse("00000000-0000-0000-0000-000000000003")
	manualOnlyID := uuid.MustParse("00000000-0000-0000-0000-000000000004")
	insertExtractionDocument(t, db, firstID, ownerID, "first", strings.Repeat("一", 200))
	insertExtractionDocument(t, db, secondID, ownerID, "second", strings.Repeat("二", 200))
	insertExtractionDocument(t, db, readyID, ownerID, "ready", strings.Repeat("就", 200))
	insertExtractionDocument(t, db, manualOnlyID, ownerID, "manual", strings.Repeat("手", 200))
	seedSystemParadigmLink(t, db, ownerID, models.ParadigmAssetKindDocument, readyID, false)
	seedSystemParadigmLinkWithOrigin(
		t, db, ownerID, models.ParadigmAssetKindDocument, manualOnlyID, false, models.ParadigmLinkOriginManual,
	)

	count, err := q.EnqueueMissingSystemParadigms(ctx, 1)
	if err != nil || count != 1 {
		t.Fatalf("first backfill count = %d err %v", count, err)
	}
	claimed, err := q.Dequeue(ctx, 1)
	if err != nil || len(claimed) != 1 || claimed[0].AssetID != firstID {
		t.Fatalf("first claimed = %#v err %v", claimed, err)
	}
	if err := q.MarkFailed(ctx, claimed[0].ID, errors.New("retry")); err != nil {
		t.Fatal(err)
	}

	count, err = q.EnqueueMissingSystemParadigms(ctx, 1)
	if err != nil || count != 1 {
		t.Fatalf("second backfill count = %d err %v", count, err)
	}
	claimed, err = q.Dequeue(ctx, 1)
	if err != nil || len(claimed) != 1 || claimed[0].AssetID != secondID {
		t.Fatalf("never-attempted asset was starved: claimed = %#v err %v", claimed, err)
	}

	count, err = q.EnqueueMissingSystemParadigms(ctx, 1)
	if err != nil || count != 1 {
		t.Fatalf("manual-only backfill count = %d err %v", count, err)
	}
	claimed, err = q.Dequeue(ctx, 1)
	if err != nil || len(claimed) != 1 || claimed[0].AssetID != manualOnlyID {
		t.Fatalf("manual system link incorrectly suppressed backfill: claimed = %#v err %v", claimed, err)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 3)
}

func TestBackfillEnqueuesOnlyAssetsMeetingUnicodeContentThreshold(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	ctx := context.Background()
	ownerID := uuid.New()
	document199ID := uuid.New()
	document200ID := uuid.New()
	documentFallback200ID := uuid.New()
	diagram199ID := uuid.New()
	diagram200ID := uuid.New()
	insertExtractionDocument(t, db, document199ID, ownerID, "document 199", strings.Repeat("文", 199))
	insertExtractionDocument(t, db, document200ID, ownerID, "document 200", strings.Repeat("文", 200))
	insertExtractionDocument(t, db, documentFallback200ID, ownerID, "document content 200", "")
	content200, err := json.Marshal(strings.Repeat("内", 198))
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("UPDATE documents SET content = ? WHERE id IN ?", string(content200), []uuid.UUID{document199ID, documentFallback200ID}).Error; err != nil {
		t.Fatal(err)
	}
	insertExtractionDiagram(t, db, diagram199ID, ownerID, "diagram 199", "mermaid", strings.Repeat("图", 199))
	insertExtractionDiagram(t, db, diagram200ID, ownerID, "diagram 200", "mermaid", strings.Repeat("图", 200))

	count, err := q.EnqueueMissingSystemParadigms(ctx, 10)
	if err != nil {
		t.Fatal(err)
	}
	if count != 3 {
		t.Fatalf("backfill count = %d, want 3", count)
	}

	var jobs []models.ParadigmExtractionJob
	if err := db.Order("asset_kind, asset_id").Find(&jobs).Error; err != nil {
		t.Fatal(err)
	}
	got := map[uuid.UUID]bool{}
	for _, job := range jobs {
		got[job.AssetID] = true
	}
	if !got[document200ID] || !got[documentFallback200ID] || !got[diagram200ID] || got[document199ID] || got[diagram199ID] {
		t.Fatalf("backfilled asset ids = %#v", got)
	}
}

func TestDispatcherBackfillDisabledSkipsEnqueue(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	ownerID := uuid.New()
	docID := uuid.New()
	insertExtractionDocument(t, db, docID, ownerID, "doc", "# doc")
	d := NewDispatcher(DispatcherConfig{Queue: q, Extractor: &Extractor{}, BackfillDisabled: true})
	d.backfillOnce(context.Background(), slog.Default())
	assertTableCount(t, db, "paradigm_extraction_jobs", 0)
}

func TestQueueStopsRevivingAndBackfillingExhaustedAssets(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	ctx := context.Background()
	ownerID := uuid.New()
	poisonID := uuid.MustParse("00000000-0000-0000-0000-00000000000a")
	insertExtractionDocument(t, db, poisonID, ownerID, "poison", "# poison")

	// 走满尝试额度：每轮 revive → claim → fail。
	for i := range MaxAttempts {
		if err := q.Enqueue(ctx, models.ParadigmAssetKindDocument, poisonID); err != nil {
			t.Fatal(err)
		}
		jobs, err := q.Dequeue(ctx, 1)
		if err != nil || len(jobs) != 1 {
			t.Fatalf("dequeue round %d = %#v err %v", i, jobs, err)
		}
		if err := q.MarkFailed(ctx, jobs[0].ID, errors.New("classified failure")); err != nil {
			t.Fatal(err)
		}
	}

	// 额度耗尽后：复活被拒，行保持 failed 终态与错误现场。
	if err := q.Enqueue(ctx, models.ParadigmAssetKindDocument, poisonID); err != nil {
		t.Fatal(err)
	}
	var row models.ParadigmExtractionJob
	if err := db.Where("asset_kind = ? AND asset_id = ?",
		models.ParadigmAssetKindDocument, poisonID).First(&row).Error; err != nil {
		t.Fatal(err)
	}
	if row.Status != models.ParadigmExtractionJobFailed || row.Attempts != MaxAttempts || row.Error == "" {
		t.Fatalf("exhausted row = %#v", row)
	}

	// backfill 不再把耗尽资产捞回候选。
	enqueued, err := q.EnqueueMissingSystemParadigms(ctx, 10)
	if err != nil {
		t.Fatal(err)
	}
	if enqueued != 0 {
		t.Fatalf("backfill enqueued exhausted asset: %d", enqueued)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 1)
}

func TestDispatcherMarksUnavailableProviderFailedAndRetryable(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
	q := NewQueue(db)
	if err := q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatal(err)
	}
	dispatcher := NewDispatcher(DispatcherConfig{
		Queue:             q,
		Extractor:         NewExtractor(db, &fakeCompletionProvider{available: false}, ""),
		Logger:            slog.New(slog.NewTextHandler(io.Discard, nil)),
		HeartbeatInterval: time.Hour,
	})
	dispatcher.drainOnce(context.Background(), dispatcher.cfg.Logger)

	var job models.ParadigmExtractionJob
	if err := db.First(&job).Error; err != nil {
		t.Fatal(err)
	}
	if job.Status != models.ParadigmExtractionJobFailed || !strings.Contains(job.Error, "not configured") || !strings.Contains(job.Error, "retry") {
		t.Fatalf("failed job = %#v", job)
	}
	assertNoParadigmHalfProduct(t, db)
	if err := q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatalf("failed job should be retryable: %v", err)
	}
	assertTableCount(t, db, "paradigm_extraction_jobs", 1)
}

func TestDispatcherClaimsEachJobOnlyWhenItCanStartHeartbeat(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	firstID := uuid.New()
	secondID := uuid.New()
	insertExtractionDocument(t, db, firstID, ownerID, "first", "# first")
	insertExtractionDocument(t, db, secondID, ownerID, "second", "# second")
	q := NewQueue(db)
	if err := q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, firstID); err != nil {
		t.Fatal(err)
	}
	if err := q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, secondID); err != nil {
		t.Fatal(err)
	}
	var firstJob models.ParadigmExtractionJob
	if err := db.Where("status = ?", models.ParadigmExtractionJobPending).
		Order("created_at ASC, id ASC").First(&firstJob).Error; err != nil {
		t.Fatal(err)
	}
	provider := &blockingCompletionProvider{
		fakeCompletionProvider: &fakeCompletionProvider{
			available: true,
			content:   validExtractionJSON(t, models.ParadigmAssetKindDocument, "/documents/"+firstJob.AssetID.String(), "first"),
		},
		started: make(chan struct{}),
		release: make(chan struct{}),
	}
	dispatcher := NewDispatcher(DispatcherConfig{
		Queue:             q,
		Extractor:         NewExtractor(db, provider, "model"),
		Logger:            slog.New(slog.NewTextHandler(io.Discard, nil)),
		HeartbeatInterval: time.Hour,
		BatchSize:         2,
	})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		dispatcher.drainOnce(ctx, dispatcher.cfg.Logger)
	}()
	select {
	case <-provider.started:
	case <-time.After(2 * time.Second):
		t.Fatal("first extraction did not start")
	}

	var processing, pending int64
	if err := db.Model(&models.ParadigmExtractionJob{}).Where("status = ?", models.ParadigmExtractionJobProcessing).Count(&processing).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Model(&models.ParadigmExtractionJob{}).Where("status = ?", models.ParadigmExtractionJobPending).Count(&pending).Error; err != nil {
		t.Fatal(err)
	}
	if processing != 1 || pending != 1 {
		t.Fatalf("leased jobs while first provider call is blocked: processing=%d pending=%d", processing, pending)
	}

	cancel()
	close(provider.release)
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("dispatcher did not stop after cancellation")
	}
}

func TestDispatcherDoesNotLogOrPersistRawProviderError(t *testing.T) {
	db := newExtractionTestDB(t)
	ownerID := uuid.New()
	documentID := uuid.New()
	insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
	q := NewQueue(db)
	if err := q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, documentID); err != nil {
		t.Fatal(err)
	}
	const sensitive = "upstream response body containing secret-token"
	var logs bytes.Buffer
	dispatcher := NewDispatcher(DispatcherConfig{
		Queue: q,
		Extractor: NewExtractor(db, &fakeCompletionProvider{
			available: true,
			err:       errors.New(sensitive),
		}, "model"),
		Logger:            slog.New(slog.NewTextHandler(&logs, nil)),
		HeartbeatInterval: time.Hour,
	})
	dispatcher.drainOnce(context.Background(), dispatcher.cfg.Logger)

	var job models.ParadigmExtractionJob
	if err := db.First(&job).Error; err != nil {
		t.Fatal(err)
	}
	if job.Status != models.ParadigmExtractionJobFailed || strings.Contains(job.Error, sensitive) {
		t.Fatalf("persisted job error = %q status = %q", job.Error, job.Status)
	}
	if strings.Contains(logs.String(), sensitive) {
		t.Fatalf("dispatcher log leaked raw provider error: %s", logs.String())
	}
}

type blockingCompletionProvider struct {
	*fakeCompletionProvider
	started chan struct{}
	release chan struct{}
	once    sync.Once
}

func (p *blockingCompletionProvider) Complete(ctx context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	p.once.Do(func() { close(p.started) })
	<-p.release
	return p.fakeCompletionProvider.Complete(ctx, req)
}

func TestDispatcherMarksSuccessAndUserEditedSkip(t *testing.T) {
	t.Run("success", func(t *testing.T) {
		db := newExtractionTestDB(t)
		ownerID := uuid.New()
		documentID := uuid.New()
		insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
		q := NewQueue(db)
		_ = q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, documentID)
		provider := &fakeCompletionProvider{available: true, content: validExtractionJSON(t, models.ParadigmAssetKindDocument, "/documents/"+documentID.String(), "ready")}
		d := NewDispatcher(DispatcherConfig{Queue: q, Extractor: NewExtractor(db, provider, "model"), Logger: slog.New(slog.NewTextHandler(io.Discard, nil)), HeartbeatInterval: time.Hour})
		d.drainOnce(context.Background(), d.cfg.Logger)
		assertSingleJobStatus(t, db, models.ParadigmExtractionJobSuccess)
		assertTableCount(t, db, "paradigms", 1)
	})

	t.Run("skipped user edited", func(t *testing.T) {
		db := newExtractionTestDB(t)
		ownerID := uuid.New()
		documentID := uuid.New()
		insertExtractionDocument(t, db, documentID, ownerID, "title", "# body")
		q := NewQueue(db)
		_ = q.Enqueue(context.Background(), models.ParadigmAssetKindDocument, documentID)
		// The ready chain appears after the job was queued; the extractor still
		// has to protect the user-edited paradigm when it claims stale work.
		seedSystemParadigmLink(t, db, ownerID, models.ParadigmAssetKindDocument, documentID, true)
		provider := &fakeCompletionProvider{available: true, content: "unused"}
		d := NewDispatcher(DispatcherConfig{Queue: q, Extractor: NewExtractor(db, provider, "model"), Logger: slog.New(slog.NewTextHandler(io.Discard, nil)), HeartbeatInterval: time.Hour})
		d.drainOnce(context.Background(), d.cfg.Logger)
		assertSingleJobStatus(t, db, models.ParadigmExtractionJobSkippedUserEdited)
		if provider.calls != 0 {
			t.Fatalf("provider calls = %d, want 0", provider.calls)
		}
	})
}

func TestDocumentTruncationPreservesOutlineAndBudget(t *testing.T) {
	raw := "# 开头\n" + strings.Repeat("内容", 200) + "\n## 中段结构\n" + strings.Repeat("细节", 200) + "\n## 结尾结构\n" + strings.Repeat("结尾", 200)
	got, truncated := truncateDocumentPreservingOutline(raw, 300)
	if !truncated || len([]rune(got)) > 300 {
		t.Fatalf("truncated = %t runes = %d", truncated, len([]rune(got)))
	}
	if !strings.Contains(got, "## 中段结构") || !strings.Contains(got, "## 结尾结构") {
		t.Fatalf("outline missing from truncated body: %s", got)
	}
}

func newExtractionTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := "file:" + uuid.NewString() + "?mode=memory&cache=shared"
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("sql DB: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })

	ddl := []string{
		`CREATE TABLE documents (
			id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL,
			markdown TEXT, content TEXT
		)`,
		`CREATE TABLE diagram_sets (
			id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
			engine TEXT NOT NULL, source TEXT NOT NULL
		)`,
		`CREATE TABLE paradigms (
			id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, visibility TEXT NOT NULL,
			target_kind TEXT NOT NULL, origin TEXT NOT NULL, title TEXT NOT NULL,
			summary TEXT NOT NULL, body_markdown TEXT NOT NULL, engine TEXT NULL,
			applicability TEXT NOT NULL, user_edited BOOLEAN NOT NULL DEFAULT FALSE,
			forked_from TEXT NULL, published_version_id TEXT NULL,
			source_meta JSON NOT NULL DEFAULT '{}', created_at DATETIME, updated_at DATETIME
		)`,
		`CREATE TABLE paradigm_versions (
			id TEXT PRIMARY KEY, paradigm_id TEXT NOT NULL, version_no INTEGER NOT NULL,
			body_markdown TEXT NOT NULL, label TEXT NOT NULL, created_by TEXT NOT NULL,
			created_at DATETIME
		)`,
		`CREATE TABLE paradigm_asset_links (
			id TEXT PRIMARY KEY, paradigm_id TEXT NOT NULL, asset_kind TEXT NOT NULL,
			asset_id TEXT NOT NULL, link_origin TEXT NOT NULL, created_by TEXT NOT NULL,
			created_at DATETIME, UNIQUE (paradigm_id, asset_kind, asset_id)
		)`,
		`CREATE TABLE paradigm_extraction_jobs (
			id TEXT PRIMARY KEY, asset_kind TEXT NOT NULL, asset_id TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending', error TEXT,
			attempts INTEGER NOT NULL DEFAULT 0, created_at DATETIME, updated_at DATETIME
		)`,
		`CREATE UNIQUE INDEX uq_paradigm_extraction_jobs_active_asset
		 ON paradigm_extraction_jobs (asset_kind, asset_id)
		 WHERE status IN ('pending', 'processing')`,
	}
	for _, statement := range ddl {
		if err := db.Exec(statement).Error; err != nil {
			t.Fatalf("create schema: %v\n%s", err, statement)
		}
	}
	return db
}

func insertExtractionDocument(t *testing.T, db *gorm.DB, id, ownerID uuid.UUID, title, markdown string) {
	t.Helper()
	if err := db.Exec("INSERT INTO documents (id, owner_id, title, markdown, content) VALUES (?, ?, ?, ?, '{}')", id, ownerID, title, markdown).Error; err != nil {
		t.Fatalf("insert document: %v", err)
	}
}

func insertExtractionDiagram(t *testing.T, db *gorm.DB, id, ownerID uuid.UUID, name, engine, source string) {
	t.Helper()
	if err := db.Exec("INSERT INTO diagram_sets (id, owner_id, name, engine, source) VALUES (?, ?, ?, ?, ?)", id, ownerID, name, engine, source).Error; err != nil {
		t.Fatalf("insert diagram: %v", err)
	}
}

func processingJob(kind models.ParadigmAssetKind, assetID uuid.UUID) models.ParadigmExtractionJob {
	return models.ParadigmExtractionJob{
		ID:        uuid.New(),
		AssetKind: kind,
		AssetID:   assetID,
		Status:    models.ParadigmExtractionJobProcessing,
		Attempts:  1,
	}
}

func validExtractionJSON(t *testing.T, kind models.ParadigmAssetKind, evidenceURL, title string) string {
	t.Helper()
	var body strings.Builder
	for _, section := range requiredSections(kind) {
		body.WriteString("## ")
		body.WriteString(section)
		body.WriteString("\n")
		body.WriteString("以源资产的可观测结构为依据，提炼可迁移做法（[证据](")
		body.WriteString(evidenceURL)
		body.WriteString(")）。\n\n")
	}
	payload := extractionOutput{
		Title:         title,
		Summary:       "浓缩的范式摘要",
		Applicability: "适用于同类资产，不适用于无关场景",
		ReverseDesign: extractionReverseDoc{Intent: "还原的设计意图", Outline: []string{"开端", "展开", "收束"}},
		BodyMarkdown:  strings.TrimSpace(body.String()),
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	return string(encoded)
}

func seedSystemParadigmLink(t *testing.T, db *gorm.DB, ownerID uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID, userEdited bool) *models.Paradigm {
	t.Helper()
	return seedSystemParadigmLinkWithOrigin(t, db, ownerID, kind, assetID, userEdited, models.ParadigmLinkOriginAuto)
}

func seedSystemParadigmLinkWithOrigin(t *testing.T, db *gorm.DB, ownerID uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID, userEdited bool, linkOrigin models.ParadigmLinkOrigin) *models.Paradigm {
	t.Helper()
	return seedParadigmLink(t, db, ownerID, kind, assetID, models.ParadigmOriginSystem, userEdited, linkOrigin)
}

func seedParadigmLinkWithOrigins(t *testing.T, db *gorm.DB, ownerID uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID, origin models.ParadigmOrigin, linkOrigin models.ParadigmLinkOrigin) *models.Paradigm {
	t.Helper()
	return seedParadigmLink(t, db, ownerID, kind, assetID, origin, false, linkOrigin)
}

func seedParadigmLink(t *testing.T, db *gorm.DB, ownerID uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID, origin models.ParadigmOrigin, userEdited bool, linkOrigin models.ParadigmLinkOrigin) *models.Paradigm {
	t.Helper()
	targetKind := models.ParadigmTargetKindDocument
	var engine *string
	if kind == models.ParadigmAssetKindDiagram {
		targetKind = models.ParadigmTargetKindDiagram
		value := "mermaid"
		engine = &value
	}
	row := &models.Paradigm{
		ID:            uuid.New(),
		OwnerID:       ownerID,
		Visibility:    models.ParadigmVisibilityPrivate,
		TargetKind:    targetKind,
		Origin:        origin,
		Title:         "system",
		Summary:       "summary",
		BodyMarkdown:  "old body",
		Engine:        engine,
		Applicability: "applicability",
		UserEdited:    userEdited,
		SourceMeta:    "{}",
	}
	if err := db.Create(row).Error; err != nil {
		t.Fatalf("seed system paradigm: %v", err)
	}
	link := &models.ParadigmAssetLink{
		ID:         uuid.New(),
		ParadigmID: row.ID,
		AssetKind:  kind,
		AssetID:    assetID,
		LinkOrigin: linkOrigin,
		CreatedBy:  ownerID,
	}
	if err := db.Create(link).Error; err != nil {
		t.Fatalf("seed system link: %v", err)
	}
	return row
}

func assertNoParadigmHalfProduct(t *testing.T, db *gorm.DB) {
	t.Helper()
	assertTableCount(t, db, "paradigms", 0)
	assertTableCount(t, db, "paradigm_versions", 0)
	assertTableCount(t, db, "paradigm_asset_links", 0)
}

func assertTableCount(t *testing.T, db *gorm.DB, table string, want int64) {
	t.Helper()
	var got int64
	if err := db.Table(table).Count(&got).Error; err != nil {
		t.Fatalf("count %s: %v", table, err)
	}
	if got != want {
		t.Fatalf("%s count = %d, want %d", table, got, want)
	}
}

func assertSingleJobStatus(t *testing.T, db *gorm.DB, want models.ParadigmExtractionJobStatus) {
	t.Helper()
	var jobs []models.ParadigmExtractionJob
	if err := db.Find(&jobs).Error; err != nil {
		t.Fatal(err)
	}
	if len(jobs) != 1 || jobs[0].Status != want {
		t.Fatalf("jobs = %#v, want one %s", jobs, want)
	}
}

func TestOperatorRetryPreservesExhaustedJobAndCoalescesReplay(t *testing.T) {
	db := newExtractionTestDB(t)
	q := NewQueue(db)
	first := processingJob(models.ParadigmAssetKindCodeset, uuid.New())
	first.Status, first.Attempts, first.Error = models.ParadigmExtractionJobFailed, MaxAttempts, "original failure"
	if err := db.Create(&first).Error; err != nil {
		t.Fatal(err)
	}
	queued, err := q.RetryExhausted(t.Context(), first.ID)
	if err != nil || !queued {
		t.Fatalf("retry: queued=%t err=%v", queued, err)
	}
	queued, err = q.RetryExhausted(t.Context(), first.ID)
	if err != nil || queued {
		t.Fatalf("replayed retry: queued=%t err=%v", queued, err)
	}
	var original models.ParadigmExtractionJob
	if err := db.First(&original, "id = ?", first.ID).Error; err != nil {
		t.Fatal(err)
	}
	if original.Status != first.Status || original.Attempts != first.Attempts || original.Error != first.Error {
		t.Fatal("retry changed original evidence")
	}
	jobs, err := q.Dequeue(t.Context(), 2)
	if err != nil || len(jobs) != 1 || jobs[0].ID == first.ID || jobs[0].AssetID != first.AssetID {
		t.Fatalf("new work: %v %v", jobs, err)
	}
}
