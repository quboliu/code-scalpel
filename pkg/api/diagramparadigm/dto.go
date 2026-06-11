package diagramparadigm

import (
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ---------- 请求 DTO ----------

// CreateParadigmRequest 创建图范式请求。engine 必填。
type CreateParadigmRequest struct {
	Name        string `json:"name" binding:"required"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	// Engine 必填（engine-bound 硬维度）。
	Engine       string `json:"engine" binding:"required"`
	BodyMarkdown string `json:"body_markdown"`
}

// CreateParadigmVersionRequest 新增版本请求。
type CreateParadigmVersionRequest struct {
	BodyMarkdown string `json:"body_markdown"`
	SetDefault   bool   `json:"set_default"`
}

// SetParadigmDefaultVersionRequest 设置默认版本请求。
type SetParadigmDefaultVersionRequest struct {
	VersionID string `json:"version_id" binding:"required,uuid"`
}

// DistillParadigmRequest 蒸馏图范式请求。
// engine 必填；source_diagram_ids 必须与 engine 同引擎（硬校验）。
type DistillParadigmRequest struct {
	// Engine 目标引擎，必填；所有 source_diagram_ids 必须同此引擎。
	Engine string `json:"engine" binding:"required"`
	// SourceDiagramIDs 用作蒸馏源的 DiagramSet ID 列表（必填）。
	SourceDiagramIDs []string `json:"source_diagram_ids" binding:"required,min=1"`
	// TargetTemplateID 可选：往已有图范式追加新版本，否则创建新范式。
	TargetTemplateID *string `json:"target_template_id" binding:"omitempty,uuid"`
	Goal             string  `json:"goal"`
	Name             string  `json:"name"`
}

// ---------- 响应 DTO ----------

// ErrorResponse 错误响应。
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ParadigmTemplateResponse 图范式头表 DTO。
type ParadigmTemplateResponse struct {
	ID                 string `json:"id"`
	Slug               string `json:"slug"`
	Name               string `json:"name"`
	Description        string `json:"description,omitempty"`
	Engine             string `json:"engine"`
	Visibility         string `json:"visibility"`
	OwnerID            string `json:"owner_id,omitempty"`
	DefaultVersionID   string `json:"default_version_id,omitempty"`
	PublishedVersionID string `json:"published_version_id,omitempty"`
	Status             string `json:"status"`
	CreatedAt          string `json:"created_at"`
	UpdatedAt          string `json:"updated_at"`
}

// ParadigmVersionResponse 图范式版本 DTO。
type ParadigmVersionResponse struct {
	ID            string `json:"id"`
	TemplateID    string `json:"template_id"`
	VersionNo     int    `json:"version_no"`
	BodyMarkdown  string `json:"body_markdown"`
	SchemaVersion int    `json:"schema_version"`
	SampleContext string `json:"sample_context,omitempty"`
	Status        string `json:"status"`
	CreatedBy     string `json:"created_by,omitempty"`
	CreatedAt     string `json:"created_at"`
	UpdatedAt     string `json:"updated_at"`
}

// ParadigmListItemResponse 列表条目 DTO（含默认版本概览）。
type ParadigmListItemResponse struct {
	ID                 string                   `json:"id"`
	Slug               string                   `json:"slug"`
	Name               string                   `json:"name"`
	Description        string                   `json:"description,omitempty"`
	Engine             string                   `json:"engine"`
	Visibility         string                   `json:"visibility"`
	OwnerID            string                   `json:"owner_id,omitempty"`
	DefaultVersionID   string                   `json:"default_version_id,omitempty"`
	PublishedVersionID string                   `json:"published_version_id,omitempty"`
	Status             string                   `json:"status"`
	DefaultVersion     *ParadigmVersionResponse `json:"default_version,omitempty"`
	VersionsCount      int64                    `json:"versions_count"`
	CreatedAt          string                   `json:"created_at"`
	UpdatedAt          string                   `json:"updated_at"`
}

// ParadigmDetailResponse 图范式详情 DTO（含版本列表）。
type ParadigmDetailResponse struct {
	Template ParadigmTemplateResponse  `json:"template"`
	Versions []ParadigmVersionResponse `json:"versions"`
}

// ListParadigmsResponse 列表响应。
type ListParadigmsResponse struct {
	Paradigms []ParadigmListItemResponse `json:"paradigms"`
	Total     int64                      `json:"total"`
}

// DistillParadigmResponse 蒸馏结果响应。
type DistillParadigmResponse struct {
	Template          ParadigmTemplateResponse `json:"template"`
	Version           ParadigmVersionResponse  `json:"version"`
	CandidateMarkdown string                   `json:"candidate_markdown"`
	CreatedTemplate   bool                     `json:"created_template"`
	Notice            string                   `json:"notice"`
}

// ---------- 转换函数 ----------

func toTemplateResponse(t *models.DiagramTemplate) ParadigmTemplateResponse {
	return ParadigmTemplateResponse{
		ID:                 t.ID.String(),
		Slug:               t.Slug,
		Name:               t.Name,
		Description:        t.Description,
		Engine:             t.Engine,
		Visibility:         t.Visibility,
		OwnerID:            t.OwnerID.String(),
		DefaultVersionID:   uuidString(t.DefaultVersionID),
		PublishedVersionID: uuidString(t.PublishedVersionID),
		Status:             t.Status,
		CreatedAt:          formatTime(t.CreatedAt),
		UpdatedAt:          formatTime(t.UpdatedAt),
	}
}

func toVersionResponse(v *models.DiagramTemplateVersion) ParadigmVersionResponse {
	return ParadigmVersionResponse{
		ID:            v.ID.String(),
		TemplateID:    v.TemplateID.String(),
		VersionNo:     v.VersionNo,
		BodyMarkdown:  v.BodyMarkdown,
		SchemaVersion: v.SchemaVersion,
		SampleContext: v.SampleContext,
		Status:        v.Status,
		CreatedBy:     uuidString(v.CreatedBy),
		CreatedAt:     formatTime(v.CreatedAt),
		UpdatedAt:     formatTime(v.UpdatedAt),
	}
}

func toDistillResponse(r *DistillResult) DistillParadigmResponse {
	return DistillParadigmResponse{
		Template:          toTemplateResponse(&r.Template),
		Version:           toVersionResponse(&r.Version),
		CandidateMarkdown: r.CandidateMarkdown,
		CreatedTemplate:   r.CreatedTemplate,
		Notice:            r.Notice,
	}
}

// ---------- 工具函数 ----------

func uuidString(id *uuid.UUID) string {
	if id == nil {
		return ""
	}
	return id.String()
}

func formatTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func truncateString(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func slugify(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == ' ', r == '_', r == '-':
			b.WriteRune('-')
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		slug = "paradigm"
	}
	return slug
}

func itoa(n int) string {
	return fmt.Sprintf("%d", n)
}

func validateCreateRequest(req CreateParadigmRequest) error {
	if strings.TrimSpace(req.Name) == "" {
		return fmt.Errorf("%w: name is required", ErrInvalidRequest)
	}
	if strings.TrimSpace(req.Engine) == "" {
		return fmt.Errorf("%w: engine is required for diagram paradigm", ErrInvalidRequest)
	}
	return nil
}
