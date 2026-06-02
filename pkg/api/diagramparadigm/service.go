// Package diagramparadigm 实现图范式（Diagram Paradigm）的 CRUD + 蒸馏 API。
// ADR 0014 §一：engine-bound 图范式，镜像写作范式结构但独立模型。
package diagramparadigm

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

var (
	ErrInvalidRequest            = errors.New("invalid diagram paradigm request")
	ErrForbidden                 = errors.New("diagram paradigm forbidden")
	ErrDiagramTemplateNotFound   = errors.New("diagram template not found")
	ErrDiagramSetNotFound        = errors.New("diagram set not found")
	ErrEngineMismatch            = errors.New("source diagram engine mismatch: all source diagrams must use the same engine as the target paradigm")
	ErrDistillLLMUnavailable     = errors.New("diagram paradigm distiller llm unavailable")
	ErrDistillLLMFailed          = errors.New("diagram paradigm distiller llm failed")
	ErrDistillInvalidOutput      = errors.New("diagram paradigm distiller returned invalid output")
)

// Service 提供图范式 CRUD + 蒸馏能力。
type Service struct {
	db       *gorm.DB
	llm      generationruntime.CompletionProvider
	llmModel string
}

// NewService 创建 Service 实例。
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// WithLLM 注入 LLM provider 用于蒸馏。
func (s *Service) WithLLM(provider generationruntime.CompletionProvider, model string) *Service {
	s.llm = provider
	s.llmModel = model
	return s
}

// findVisibleTemplate 查询用户可见的图范式（system 或 owner_id 匹配，且未归档）。
func (s *Service) findVisibleTemplate(userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := s.db.Where("id = ? AND status <> ?", templateID, models.DiagramTemplateStatusArchived).
		Where("visibility = ? OR owner_id = ?", models.DiagramTemplateVisibilitySystem, userID).
		First(&t).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramTemplateNotFound
		}
		return nil, err
	}
	return &t, nil
}

// findMutableTemplate 查询用户可变更的图范式（owner_id 匹配，且 status=active）。
func (s *Service) findMutableTemplate(db *gorm.DB, userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := db.Where("id = ? AND status = ?", templateID, models.DiagramTemplateStatusActive).
		Where("visibility = ? OR owner_id = ?", models.DiagramTemplateVisibilitySystem, userID).
		First(&t).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramTemplateNotFound
		}
		return nil, err
	}
	if t.Visibility == models.DiagramTemplateVisibilitySystem {
		return nil, ErrForbidden
	}
	if t.OwnerID == nil || *t.OwnerID != userID {
		return nil, ErrForbidden
	}
	return &t, nil
}

// templateVersions 查询图范式的所有版本，按版本号降序。
func (s *Service) templateVersions(templateID uuid.UUID) ([]models.DiagramTemplateVersion, error) {
	var vs []models.DiagramTemplateVersion
	err := s.db.Where("template_id = ?", templateID).Order("version_no DESC").Find(&vs).Error
	return vs, err
}

// defaultTemplateVersion 查询默认版本（优先 DefaultVersionID，否则取最新活跃版本）。
func (s *Service) defaultTemplateVersion(t *models.DiagramTemplate) (*models.DiagramTemplateVersion, error) {
	var v models.DiagramTemplateVersion
	if t.DefaultVersionID != nil {
		err := s.db.First(&v, "id = ? AND template_id = ? AND status = ?",
			*t.DefaultVersionID, t.ID, models.DiagramTemplateStatusActive).Error
		if err == nil {
			return &v, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}
	err := s.db.Where("template_id = ? AND status = ?", t.ID, models.DiagramTemplateStatusActive).
		Order("version_no DESC").First(&v).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &v, nil
}

// uniqueSlug 生成唯一 slug，避免冲突（最多尝试 10 次加数字后缀）。
func (s *Service) uniqueSlug(db *gorm.DB, base string) (string, error) {
	slug := slugify(base)
	candidate := slug
	for i := 1; i <= 10; i++ {
		var count int64
		if err := db.Model(&models.DiagramTemplate{}).Where("slug = ?", candidate).Count(&count).Error; err != nil {
			return "", err
		}
		if count == 0 {
			return candidate, nil
		}
		candidate = slug + "-" + itoa(i)
	}
	return candidate + "-" + uuid.New().String()[:8], nil
}

// ---------- CRUD ----------

// ListParadigms 列出用户可见的图范式（system + 自己的）。
func (s *Service) ListParadigms(userID uuid.UUID) ([]ParadigmListItemResponse, int64, error) {
	var templates []models.DiagramTemplate
	query := s.db.Model(&models.DiagramTemplate{}).
		Where("status <> ?", models.DiagramTemplateStatusArchived).
		Where("visibility = ? OR owner_id = ?", models.DiagramTemplateVisibilitySystem, userID)

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if err := query.Order("engine ASC, visibility ASC, name ASC").Find(&templates).Error; err != nil {
		return nil, 0, err
	}

	out := make([]ParadigmListItemResponse, 0, len(templates))
	for i := range templates {
		item, err := s.toListItem(userID, &templates[i])
		if err != nil {
			return nil, 0, err
		}
		out = append(out, item)
	}
	return out, total, nil
}

// GetParadigm 查询单个图范式（含版本列表）。
func (s *Service) GetParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	t, err := s.findVisibleTemplate(userID, templateID)
	if err != nil {
		return nil, err
	}
	vs, err := s.templateVersions(t.ID)
	if err != nil {
		return nil, err
	}
	vrs := make([]ParadigmVersionResponse, 0, len(vs))
	for i := range vs {
		vrs = append(vrs, toVersionResponse(&vs[i]))
	}
	return &ParadigmDetailResponse{
		Template: toTemplateResponse(t),
		Versions: vrs,
	}, nil
}

// CreateParadigm 创建一个新的图范式（私有，owner = userID）。
func (s *Service) CreateParadigm(userID uuid.UUID, req CreateParadigmRequest) (*ParadigmDetailResponse, error) {
	if err := validateCreateRequest(req); err != nil {
		return nil, err
	}

	var templateID uuid.UUID
	err := s.db.Transaction(func(tx *gorm.DB) error {
		slug, err := s.uniqueSlug(tx, firstNonEmpty(req.Slug, req.Name))
		if err != nil {
			return err
		}
		t := models.DiagramTemplate{
			ID:          uuid.New(),
			Slug:        slug,
			Name:        truncateString(req.Name, 255),
			Description: req.Description,
			Engine:      req.Engine,
			OwnerID:     &userID,
			Visibility:  models.DiagramTemplateVisibilityPrivate,
			Status:      models.DiagramTemplateStatusActive,
		}
		if err := tx.Create(&t).Error; err != nil {
			return err
		}
		v := models.DiagramTemplateVersion{
			ID:            uuid.New(),
			TemplateID:    t.ID,
			VersionNo:     1,
			BodyMarkdown:  req.BodyMarkdown,
			SchemaVersion: 0,
			ParadigmJSON:  "{}",
			SampleContext: "{}",
			Status:        models.DiagramTemplateStatusActive,
			CreatedBy:     &userID,
		}
		if err := tx.Create(&v).Error; err != nil {
			return err
		}
		if err := tx.Model(&t).Update("default_version_id", v.ID).Error; err != nil {
			return err
		}
		templateID = t.ID
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

// CreateParadigmVersion 新增一个版本到已有图范式。
func (s *Service) CreateParadigmVersion(userID, templateID uuid.UUID, req CreateParadigmVersionRequest) (*ParadigmDetailResponse, error) {
	t, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		var maxVer int
		if err := tx.Model(&models.DiagramTemplateVersion{}).
			Where("template_id = ?", t.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVer).Error; err != nil {
			return err
		}
		v := models.DiagramTemplateVersion{
			ID:            uuid.New(),
			TemplateID:    t.ID,
			VersionNo:     maxVer + 1,
			BodyMarkdown:  req.BodyMarkdown,
			SchemaVersion: 0,
			ParadigmJSON:  "{}",
			SampleContext: "{}",
			Status:        models.DiagramTemplateStatusActive,
			CreatedBy:     &userID,
		}
		if err := tx.Create(&v).Error; err != nil {
			return err
		}
		if req.SetDefault {
			return tx.Model(t).Update("default_version_id", v.ID).Error
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

// SetParadigmDefaultVersion 设置图范式的默认版本。
func (s *Service) SetParadigmDefaultVersion(userID, templateID, versionID uuid.UUID) (*ParadigmDetailResponse, error) {
	t, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	var count int64
	if err := s.db.Model(&models.DiagramTemplateVersion{}).
		Where("id = ? AND template_id = ? AND status = ?", versionID, t.ID, models.DiagramTemplateStatusActive).
		Count(&count).Error; err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrDiagramTemplateNotFound
	}
	if err := s.db.Model(t).Update("default_version_id", versionID).Error; err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

// ArchiveParadigm 归档图范式（软删除）。
func (s *Service) ArchiveParadigm(userID, templateID uuid.UUID) error {
	t, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return err
	}
	return s.db.Model(t).Update("status", models.DiagramTemplateStatusArchived).Error
}

// ---------- 辅助 DTO 转换 ----------

func (s *Service) toListItem(userID uuid.UUID, t *models.DiagramTemplate) (ParadigmListItemResponse, error) {
	var versionCount int64
	if err := s.db.Model(&models.DiagramTemplateVersion{}).
		Where("template_id = ? AND status = ?", t.ID, models.DiagramTemplateStatusActive).
		Count(&versionCount).Error; err != nil {
		return ParadigmListItemResponse{}, err
	}
	defV, err := s.defaultTemplateVersion(t)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}
	var defVR *ParadigmVersionResponse
	if defV != nil {
		r := toVersionResponse(defV)
		defVR = &r
	}
	return ParadigmListItemResponse{
		ID:               t.ID.String(),
		Slug:             t.Slug,
		Name:             t.Name,
		Description:      t.Description,
		Engine:           t.Engine,
		Visibility:       t.Visibility,
		OwnerID:          uuidString(t.OwnerID),
		DefaultVersionID: uuidString(t.DefaultVersionID),
		Status:           t.Status,
		DefaultVersion:   defVR,
		VersionsCount:    versionCount,
		CreatedAt:        formatTime(t.CreatedAt),
		UpdatedAt:        formatTime(t.UpdatedAt),
	}, nil
}
