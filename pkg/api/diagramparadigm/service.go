// Package diagramparadigm 实现图范式（Diagram Paradigm）的 CRUD + 蒸馏 API。
// ADR 0014 §一：engine-bound 图范式，镜像写作范式结构但独立模型。
package diagramparadigm

import (
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

var (
	ErrInvalidRequest          = errors.New("invalid diagram paradigm request")
	ErrForbidden               = errors.New("diagram paradigm forbidden")
	ErrDiagramTemplateNotFound = errors.New("diagram template not found")
	ErrDiagramSetNotFound      = errors.New("diagram set not found")
	ErrEngineMismatch          = errors.New("source diagram engine mismatch: all source diagrams must use the same engine as the target paradigm")
	ErrDistillLLMUnavailable   = errors.New("diagram paradigm distiller llm unavailable")
	ErrDistillLLMFailed        = errors.New("diagram paradigm distiller llm failed")
	ErrDistillInvalidOutput    = errors.New("diagram paradigm distiller returned invalid output")
	ErrForkSourceNotPublic     = errors.New("fork source must be a public or system diagram paradigm")
	ErrForkAlreadyExists       = errors.New("you already have a fork of this diagram paradigm")
	ErrPublishedVersionMissing = errors.New("diagram paradigm has no version to publish")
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

// findVisibleTemplate 查询用户可见的图范式（public 或 owner_id 匹配，且未归档）。
func (s *Service) findVisibleTemplate(userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := s.db.Where("id = ? AND status <> ?", templateID, models.DiagramTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&t).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramTemplateNotFound
		}
		return nil, err
	}
	return &t, nil
}

// bindVisibleTemplate 查询「绑定/借用可见」的图范式：owner 可读编辑态；
// 他人的 public 范式必须已有 published_version_id（Reference 借用，ADR 0013 双轨）。
func (s *Service) bindVisibleTemplate(userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := s.db.Where("id = ? AND status <> ?", templateID, models.DiagramTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&t).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramTemplateNotFound
		}
		return nil, err
	}
	return &t, nil
}

func diagramTemplateOwnedBy(userID uuid.UUID, t *models.DiagramTemplate) bool {
	return t != nil && authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(t.OwnerID))
}

// findMutableTemplate 查询用户可变更的图范式（owner_id 匹配，且 status=active）。
func (s *Service) findMutableTemplate(db *gorm.DB, userID, templateID uuid.UUID) (*models.DiagramTemplate, error) {
	var t models.DiagramTemplate
	err := db.Where("id = ? AND status = ?", templateID, models.DiagramTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).Gorm()).
		First(&t).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramTemplateNotFound
		}
		return nil, err
	}
	// owner-only mutate（system/平台资产 owner_id=NULL 恒不可改）。原先的
	// visibility==system 检查与 owner==nil 重复，统一走 assets.CanMutate。
	if !assets.CanMutate(userID, t.OwnerID) {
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

// publishedTemplateVersion 查询公开消费版本。public 范式没有发布指针视为不可消费。
func (s *Service) publishedTemplateVersion(t *models.DiagramTemplate) (*models.DiagramTemplateVersion, error) {
	if t.PublishedVersionID == nil {
		return nil, ErrPublishedVersionMissing
	}
	var v models.DiagramTemplateVersion
	err := s.db.First(&v, "id = ? AND template_id = ? AND status = ?",
		*t.PublishedVersionID, t.ID, models.DiagramTemplateStatusActive).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPublishedVersionMissing
		}
		return nil, err
	}
	return &v, nil
}

func (s *Service) visibleTemplateVersions(userID uuid.UUID, t *models.DiagramTemplate) ([]models.DiagramTemplateVersion, error) {
	if diagramTemplateOwnedBy(userID, t) {
		return s.templateVersions(t.ID)
	}
	v, err := s.publishedTemplateVersion(t)
	if err != nil {
		return nil, err
	}
	return []models.DiagramTemplateVersion{*v}, nil
}

func (s *Service) listItemVersion(userID uuid.UUID, t *models.DiagramTemplate) (*models.DiagramTemplateVersion, error) {
	if diagramTemplateOwnedBy(userID, t) {
		return s.defaultTemplateVersion(t)
	}
	return s.publishedTemplateVersion(t)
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
// engine 可选过滤：非空时只返回指定引擎的图范式（@图范式 选择器用）。
// q 可选过滤：非空时按名称模糊搜索（@diagram_paradigm 候选浮层用，ADR 0015 §A.3）。
func (s *Service) ListParadigms(userID uuid.UUID, engine, q string) ([]ParadigmListItemResponse, int64, error) {
	var templates []models.DiagramTemplate
	query := s.db.Model(&models.DiagramTemplate{}).
		Where("status <> ?", models.DiagramTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm())

	if engine != "" {
		query = query.Where("engine = ?", engine)
	}
	if q = strings.TrimSpace(q); q != "" {
		query = query.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}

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
	vs, err := s.visibleTemplateVersions(userID, t)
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
			OwnerID:     userID,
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

// PublishParadigm freezes the current default version as the public frame.
func (s *Service) PublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	t, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		return assets.PublishPointer(tx, diagramTemplatePublishConfig(), userID, t.ID)
	}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

// UnpublishParadigm removes the public frame and makes the template private.
func (s *Service) UnpublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	t, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		return assets.UnpublishPointer(tx, diagramTemplatePublishConfig(), userID, t.ID)
	}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func diagramTemplatePublishConfig() assets.PublishPointerConfig[models.DiagramTemplate] {
	return assets.PublishPointerConfig[models.DiagramTemplate]{
		Model:        &models.DiagramTemplate{},
		PublicValue:  models.DiagramTemplateVisibilityPublic,
		PrivateValue: models.DiagramTemplateVisibilityPrivate,
		NotFound:     ErrDiagramTemplateNotFound,
		AssetID: func(row *models.DiagramTemplate) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *models.DiagramTemplate) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(tx *gorm.DB, row *models.DiagramTemplate) (uuid.UUID, map[string]any, error) {
			if row.DefaultVersionID == nil {
				return uuid.Nil, nil, ErrPublishedVersionMissing
			}
			var count int64
			if err := tx.Model(&models.DiagramTemplateVersion{}).
				Where("id = ? AND template_id = ? AND status = ?", *row.DefaultVersionID, row.ID, models.DiagramTemplateStatusActive).
				Count(&count).Error; err != nil {
				return uuid.Nil, nil, err
			}
			if count == 0 {
				return uuid.Nil, nil, ErrPublishedVersionMissing
			}
			return *row.DefaultVersionID, nil, nil
		},
	}
}

// ArchiveParadigm 归档图范式（软删除）。
func (s *Service) ArchiveParadigm(userID, templateID uuid.UUID) error {
	t, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return err
	}
	return s.db.Model(t).Update("status", models.DiagramTemplateStatusArchived).Error
}

// ---------- Fork ----------

// ForkParadigm fork 一个 public/system 图范式到当前用户（同引擎拷贝+溯源）。
//
// 安全约束（ADR 0014 §一 §3）：
//  1. 只允许 fork public 或 system 图范式；非 public→ErrForkSourceNotPublic（对外呈现 404 防信息泄漏）。
//  2. 幂等：同一用户对同一源图范式只能 fork 一次（重复请求返回 ErrForkAlreadyExists）。
//  3. 新建 owned private 图范式，engine 与源相同；默认版本 body 拷贝源的默认版本（无版本时留空）。
//  4. ForkedFromID 记录血缘，写后不可更改。
func (s *Service) ForkParadigm(userID, srcTemplateID uuid.UUID) (*ParadigmDetailResponse, error) {
	// 1. 查源图范式（必须是 public 或 system，且 active）
	var src models.DiagramTemplate
	err := s.db.Where("id = ? AND status = ?", srcTemplateID, models.DiagramTemplateStatusActive).
		First(&src).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramTemplateNotFound
		}
		return nil, err
	}
	if src.Visibility != models.DiagramTemplateVisibilityPublic || src.PublishedVersionID == nil {
		// 对外不区分「无权限」和「不存在」，统一返回 NotFound（防信息泄漏）
		return nil, ErrDiagramTemplateNotFound
	}

	// 2. 幂等检查：当前用户是否已 fork 过此源
	existingID, err := assets.ExistingActiveForkID(s.db, assets.ForkGuardOptions{
		Table:          "diagram_templates",
		StatusColumn:   "status",
		InactiveStatus: models.DiagramTemplateStatusArchived,
	}, userID, srcTemplateID)
	if err != nil {
		return nil, err
	}
	if existingID != nil {
		return nil, fmt.Errorf("%w: existing fork %s", ErrForkAlreadyExists, existingID.String())
	}

	// 3. 读取源图范式的发布版本 body（无发布帧则拒绝，防草稿泄漏）
	srcDefV, err := s.publishedTemplateVersion(&src)
	if err != nil {
		return nil, err
	}
	srcBody := ""
	if srcDefV != nil {
		srcBody = srcDefV.BodyMarkdown
	}

	// 4. 事务：创建新 DiagramTemplate + v1 版本 + 设置 default_version_id
	var newTemplateID uuid.UUID
	err = s.db.Transaction(func(tx *gorm.DB) error {
		forkName := src.Name + "（fork）"
		slug, err := s.uniqueSlug(tx, forkName)
		if err != nil {
			return err
		}
		newT := models.DiagramTemplate{
			ID:           uuid.New(),
			Slug:         slug,
			Name:         forkName,
			Description:  src.Description,
			Engine:       src.Engine, // engine 必须与源相同（ADR 0014 §一 §3 同引擎约束）
			OwnerID:      userID,
			Visibility:   models.DiagramTemplateVisibilityPrivate,
			Status:       models.DiagramTemplateStatusActive,
			ForkedFromID: &srcTemplateID,
		}
		if err := tx.Create(&newT).Error; err != nil {
			return err
		}
		v1 := models.DiagramTemplateVersion{
			ID:            uuid.New(),
			TemplateID:    newT.ID,
			VersionNo:     1,
			BodyMarkdown:  srcBody,
			SchemaVersion: 0,
			ParadigmJSON:  "{}",
			SampleContext: "{}",
			Status:        models.DiagramTemplateStatusActive,
			CreatedBy:     &userID,
		}
		if err := tx.Create(&v1).Error; err != nil {
			return err
		}
		if err := tx.Model(&newT).Update("default_version_id", v1.ID).Error; err != nil {
			return err
		}
		newTemplateID = newT.ID
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, newTemplateID)
}

// ---------- 辅助 DTO 转换 ----------

func (s *Service) toListItem(userID uuid.UUID, t *models.DiagramTemplate) (ParadigmListItemResponse, error) {
	var versionCount int64
	if err := s.db.Model(&models.DiagramTemplateVersion{}).
		Where("template_id = ? AND status = ?", t.ID, models.DiagramTemplateStatusActive).
		Count(&versionCount).Error; err != nil {
		return ParadigmListItemResponse{}, err
	}
	defV, err := s.listItemVersion(userID, t)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}
	var defVR *ParadigmVersionResponse
	if defV != nil {
		r := toVersionResponse(defV)
		defVR = &r
	}
	return ParadigmListItemResponse{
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
		DefaultVersion:     defVR,
		VersionsCount:      versionCount,
		CreatedAt:          formatTime(t.CreatedAt),
		UpdatedAt:          formatTime(t.UpdatedAt),
	}, nil
}
