package paradigm

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

func TestHandlerCreateLinkRejectsPublicAutoOrigin(t *testing.T) {
	db, service := newTestService(t)
	ownerID := uuid.New()
	paradigm := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindDocument, nil, "body")
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, assetID, ownerID)
	router := newParadigmHandlerTestRouter(service, ownerID)

	body := []byte(`{"asset_kind":"document","asset_id":"` + assetID.String() + `","link_origin":"auto"}`)
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/v1/paradigms/"+paradigm.ID.String()+"/links", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	router.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("CreateLink auto status = %d, want 400; body=%s", recorder.Code, recorder.Body.String())
	}
	var response ErrorResponse
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode error response: %v", err)
	}
	if response.Error != "Invalid request" || !strings.Contains(response.Details, "server-controlled") {
		t.Fatalf("CreateLink auto response = %#v", response)
	}
	var count int64
	if err := db.Model(&models.ParadigmAssetLink{}).Count(&count).Error; err != nil {
		t.Fatalf("count links after rejected auto origin: %v", err)
	}
	if count != 0 {
		t.Fatalf("links after rejected auto origin = %d, want 0", count)
	}
}

func TestHandlerListParadigmsByAssetIncludesLatestExtraction(t *testing.T) {
	db, service := newTestService(t)
	ownerID := uuid.New()
	otherOwnerID := uuid.New()
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindDocument, assetID, ownerID)
	paradigm := mustCreateParadigm(t, service, ownerID, models.ParadigmTargetKindDocument, nil, "body")
	if _, err := service.CreateLink(t.Context(), ownerID, paradigm.ID, CreateLinkRequest{
		AssetKind: models.ParadigmAssetKindDocument,
		AssetID:   assetID.String(),
	}); err != nil {
		t.Fatalf("CreateLink: %v", err)
	}

	older := time.Date(2026, 7, 15, 10, 0, 0, 0, time.UTC)
	insertExtractionJob(t, db, uuid.New(), models.ParadigmAssetKindDocument, assetID, models.ParadigmExtractionJobSuccess, "", older)
	insertExtractionJob(t, db, uuid.New(), models.ParadigmAssetKindDocument, assetID, models.ParadigmExtractionJobFailed, "provider unavailable", older.Add(time.Minute))

	path := "/api/v1/paradigms/by-asset?asset_kind=document&asset_id=" + assetID.String()
	recorder := httptest.NewRecorder()
	newParadigmHandlerTestRouter(service, ownerID).ServeHTTP(
		recorder,
		httptest.NewRequest(http.MethodGet, path, nil),
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("by-asset status = %d, want 200; body=%s", recorder.Code, recorder.Body.String())
	}
	var response ListParadigmsByAssetResponse
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode by-asset response: %v", err)
	}
	if response.Total != 1 || len(response.Paradigms) != 1 || response.Paradigms[0].ID != paradigm.ID.String() {
		t.Fatalf("by-asset paradigms = %#v", response)
	}
	if response.Extraction == nil || response.Extraction.Status != models.ParadigmExtractionJobFailed || response.Extraction.Error != "provider unavailable" {
		t.Fatalf("by-asset extraction = %#v", response.Extraction)
	}

	crossOwner := httptest.NewRecorder()
	newParadigmHandlerTestRouter(service, otherOwnerID).ServeHTTP(
		crossOwner,
		httptest.NewRequest(http.MethodGet, path, nil),
	)
	if crossOwner.Code != http.StatusNotFound {
		t.Fatalf("cross-owner by-asset status = %d, want 404; body=%s", crossOwner.Code, crossOwner.Body.String())
	}
	if strings.Contains(crossOwner.Body.String(), "provider unavailable") {
		t.Fatalf("cross-owner by-asset leaked extraction error: %s", crossOwner.Body.String())
	}
}

func TestHandlerListParadigmsByAssetEncodesNullWithoutJob(t *testing.T) {
	db, service := newTestService(t)
	ownerID := uuid.New()
	assetID := uuid.New()
	insertAsset(t, db, models.ParadigmAssetKindCodeset, assetID, ownerID)
	path := "/api/v1/paradigms/by-asset?asset_kind=codeset&asset_id=" + assetID.String()

	recorder := httptest.NewRecorder()
	newParadigmHandlerTestRouter(service, ownerID).ServeHTTP(
		recorder,
		httptest.NewRequest(http.MethodGet, path, nil),
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("by-asset without job status = %d, want 200; body=%s", recorder.Code, recorder.Body.String())
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(recorder.Body.Bytes(), &raw); err != nil {
		t.Fatalf("decode by-asset raw response: %v", err)
	}
	extraction, exists := raw["extraction"]
	if !exists || string(extraction) != "null" {
		t.Fatalf("by-asset extraction raw = %s (exists=%v), want null", extraction, exists)
	}
}

func TestHandlerCreateDraftReturns503WhenLLMIsUnavailable(t *testing.T) {
	_, service := newTestService(t)
	ownerID := uuid.New()
	service.WithCompletionProvider(&draftFakeProvider{}, "model")
	recorder := httptest.NewRecorder()
	newParadigmHandlerTestRouter(service, ownerID).ServeHTTP(
		recorder,
		httptest.NewRequest(http.MethodPost, "/api/v1/paradigms/draft", strings.NewReader(`{"target_kind":"document","intent":"起草"}`)),
	)
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("draft unavailable status = %d, want 503; body=%s", recorder.Code, recorder.Body.String())
	}
}

func newParadigmHandlerTestRouter(service *Service, userID uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(service).RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, userID)
		c.Next()
	})
	return router
}
