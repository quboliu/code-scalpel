package upload

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

type stubRepo struct {
	project *models.Project
	err     error
}

func (r *stubRepo) FindProjectByID(_ context.Context, _ uuid.UUID) (*models.Project, error) {
	return r.project, r.err
}

func TestUploadSourceArchiveServiceAuthz(t *testing.T) {
	owner := uuid.New()
	stranger := uuid.New()
	projectID := uuid.New()

	t.Run("项目不存在", func(t *testing.T) {
		svc := &Service{repo: &stubRepo{err: gorm.ErrRecordNotFound}}
		_, err := svc.UploadSourceArchive(context.Background(), projectID, owner, bytes.NewReader(nil), 0)
		if err != ErrProjectNotFound {
			t.Fatalf("want ErrProjectNotFound, got %v", err)
		}
	})

	t.Run("非 owner 拒绝（s3 不被触及）", func(t *testing.T) {
		svc := &Service{repo: &stubRepo{project: &models.Project{OwnerID: owner}}}
		_, err := svc.UploadSourceArchive(context.Background(), projectID, stranger, bytes.NewReader(nil), 0)
		if err != ErrNotAuthorized {
			t.Fatalf("want ErrNotAuthorized, got %v", err)
		}
	})
}

func multipartBody(t *testing.T, field, filename string, content []byte) (*bytes.Buffer, string) {
	t.Helper()
	buf := &bytes.Buffer{}
	w := multipart.NewWriter(buf)
	fw, err := w.CreateFormFile(field, filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fw.Write(content); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf, w.FormDataContentType()
}

func performUpload(t *testing.T, h *Handler, body *bytes.Buffer, contentType string) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	rec := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(rec)
	req := httptest.NewRequest(http.MethodPost, "/projects/"+uuid.NewString()+"/source-archive", body)
	req.Header.Set("Content-Type", contentType)
	c.Request = req
	c.Params = gin.Params{{Key: "id", Value: uuid.NewString()}}
	c.Set(middleware.ContextKeyUserID, uuid.New())
	h.UploadSourceArchive(c)
	return rec
}

func TestUploadSourceArchiveHandlerValidation(t *testing.T) {
	h := NewHandler(&Service{}) // 校验失败路径不触及 service 依赖

	t.Run("非 zip 拒绝", func(t *testing.T) {
		body, ct := multipartBody(t, "file", "source.tar.gz", []byte("x"))
		rec := performUpload(t, h, body, ct)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("want 400, got %d: %s", rec.Code, rec.Body.String())
		}
	})

	t.Run("缺 file 字段拒绝", func(t *testing.T) {
		body, ct := multipartBody(t, "not_file", "a.zip", []byte("x"))
		rec := performUpload(t, h, body, ct)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("want 400, got %d: %s", rec.Code, rec.Body.String())
		}
	})
}
