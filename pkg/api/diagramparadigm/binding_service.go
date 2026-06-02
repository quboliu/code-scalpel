package diagramparadigm

// binding_service.go 实现 DiagramSet↔图范式绑定 CRUD（ADR 0014 §一 §6）。
// 核心约束：引擎一致性强校验（DiagramSet.Engine == DiagramTemplate.Engine），
// 防漂移第一闸；owner 隔离（图只能绑自己的；图范式须 system 或自己的）。
// task 202606012100-phase-c-aggregation（Slice 3）

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	// ErrDiagramSetNotOwned 当前用户不是 DiagramSet 的 owner。
	ErrDiagramSetNotOwned = errors.New("diagram set not owned by caller")
	// ErrDiagramParadigmNotBound DiagramSet 未绑定任何图范式。
	ErrDiagramParadigmNotBound = errors.New("diagram set has no bound diagram paradigm")
	// ErrBindingEngineMismatch 绑定时引擎不一致（防漂移第一闸）。
	ErrBindingEngineMismatch = errors.New("binding engine mismatch: diagram engine must match paradigm engine")
	// ErrBindingDefaultVersionMissing 图范式无默认版本，无法升级。
	ErrBindingDefaultVersionMissing = errors.New("diagram paradigm has no default version for upgrade")
)

// DiagramParadigmBindingRequest 绑定/解绑请求体。
// paradigm_version_id 为 null / 空串时表示解绑。
type DiagramParadigmBindingRequest struct {
	// ParadigmVersionID 图范式版本 ID。null / "" 表示解绑。
	ParadigmVersionID *string `json:"paradigm_version_id"`
}

// DiagramParadigmBindingResponse 当前绑定状态响应。
type DiagramParadigmBindingResponse struct {
	// Bound 是否已绑定。
	Bound bool `json:"bound"`
	// BoundVersionID 当前绑定的版本 ID（bound=false 时为空）。
	BoundVersionID string `json:"bound_version_id,omitempty"`
	// Template 绑定的图范式头表（bound=false 时为空）。
	Template *ParadigmTemplateResponse `json:"template,omitempty"`
	// Version 绑定的版本详情（bound=false 时为空）。
	Version *ParadigmVersionResponse `json:"version,omitempty"`
	// CanUpgrade 是否有更新的默认版本可以升级（bound=false 时恒 false）。
	CanUpgrade bool `json:"can_upgrade"`
}

// unboundDiagramParadigmBindingResponse 返回未绑定状态响应。
func unboundDiagramParadigmBindingResponse() *DiagramParadigmBindingResponse {
	return &DiagramParadigmBindingResponse{Bound: false}
}

// ---------- 内部辅助 ----------

// findOwnedDiagramSet 查询当前用户拥有的 DiagramSet（非 builtin + owner 匹配）。
func (s *Service) findOwnedDiagramSet(diagramSetID, userID uuid.UUID) (*models.DiagramSet, error) {
	var d models.DiagramSet
	if err := s.db.First(&d, "id = ?", diagramSetID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDiagramSetNotFound
		}
		return nil, err
	}
	// builtin 图不允许绑定（builtin 是平台样例，不是用户工作区图）
	if d.SourceKind == models.DiagramSourceBuiltin {
		return nil, ErrDiagramSetNotOwned
	}
	if d.OwnerID == nil || *d.OwnerID != userID {
		return nil, ErrDiagramSetNotOwned
	}
	return &d, nil
}

// findVisibleTemplateVersion 查询可见的图范式版本（含 template 头表）。
// 可见条件：template visibility=system 或 owner=userID，且 status 未归档。
func (s *Service) findVisibleTemplateVersionByID(userID, versionID uuid.UUID) (*models.DiagramTemplate, *models.DiagramTemplateVersion, error) {
	var v models.DiagramTemplateVersion
	if err := s.db.First(&v, "id = ? AND status = ?", versionID, models.DiagramTemplateStatusActive).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrDiagramTemplateNotFound
		}
		return nil, nil, err
	}
	t, err := s.findVisibleTemplate(userID, v.TemplateID)
	if err != nil {
		return nil, nil, err
	}
	return t, &v, nil
}

// buildBindingResponse 构造绑定响应（可升级状态计算）。
func (s *Service) buildBindingResponse(t *models.DiagramTemplate, v *models.DiagramTemplateVersion) *DiagramParadigmBindingResponse {
	tr := toTemplateResponse(t)
	vr := toVersionResponse(v)

	// CanUpgrade：默认版本存在且与当前绑定版本不同。
	canUpgrade := false
	if t.DefaultVersionID != nil && *t.DefaultVersionID != v.ID {
		canUpgrade = true
	}
	return &DiagramParadigmBindingResponse{
		Bound:          true,
		BoundVersionID: v.ID.String(),
		Template:       &tr,
		Version:        &vr,
		CanUpgrade:     canUpgrade,
	}
}

// ---------- 公开服务方法 ----------

// GetDiagramParadigmBinding 查询 DiagramSet 的当前图范式绑定状态。
// 仅限 owner 查询（防信息泄漏）。
func (s *Service) GetDiagramParadigmBinding(diagramSetID, userID uuid.UUID) (*DiagramParadigmBindingResponse, error) {
	d, err := s.findOwnedDiagramSet(diagramSetID, userID)
	if err != nil {
		return nil, err
	}
	if d.BoundDiagramTemplateVersionID == nil {
		return unboundDiagramParadigmBindingResponse(), nil
	}
	t, v, err := s.findVisibleTemplateVersionByID(userID, *d.BoundDiagramTemplateVersionID)
	if err != nil {
		// 版本已失效（归档/删除）→ 返回未绑定状态而非 500
		return unboundDiagramParadigmBindingResponse(), nil
	}
	return s.buildBindingResponse(t, v), nil
}

// SetDiagramParadigmBinding 设置或解绑 DiagramSet 的图范式版本。
// paradigm_version_id 为 nil / "" 时解绑。
// 硬约束：引擎一致（DiagramSet.Engine == DiagramTemplate.Engine），防漂移第一闸。
func (s *Service) SetDiagramParadigmBinding(diagramSetID, userID uuid.UUID, req DiagramParadigmBindingRequest) (*DiagramParadigmBindingResponse, error) {
	d, err := s.findOwnedDiagramSet(diagramSetID, userID)
	if err != nil {
		return nil, err
	}

	// 解绑
	if req.ParadigmVersionID == nil || strings.TrimSpace(*req.ParadigmVersionID) == "" {
		if err := s.db.Model(d).Update("bound_diagram_template_version_id", nil).Error; err != nil {
			return nil, err
		}
		return unboundDiagramParadigmBindingResponse(), nil
	}

	versionID, err := uuid.Parse(strings.TrimSpace(*req.ParadigmVersionID))
	if err != nil {
		return nil, ErrInvalidRequest
	}

	t, v, err := s.findVisibleTemplateVersionByID(userID, versionID)
	if err != nil {
		return nil, err
	}

	// 引擎一致性强校验（防漂移第一闸）
	if !strings.EqualFold(strings.TrimSpace(d.Engine), strings.TrimSpace(t.Engine)) {
		return nil, ErrBindingEngineMismatch
	}

	if err := s.db.Model(d).Update("bound_diagram_template_version_id", v.ID).Error; err != nil {
		return nil, err
	}
	return s.GetDiagramParadigmBinding(diagramSetID, userID)
}

// UpgradeDiagramParadigmBinding 升级绑定到图范式的默认版本。
// 图范式须已绑定且有默认版本；引擎一致仍须满足（幂等保障，防跨引擎 drift）。
func (s *Service) UpgradeDiagramParadigmBinding(diagramSetID, userID uuid.UUID) (*DiagramParadigmBindingResponse, error) {
	d, err := s.findOwnedDiagramSet(diagramSetID, userID)
	if err != nil {
		return nil, err
	}
	if d.BoundDiagramTemplateVersionID == nil {
		return nil, ErrDiagramParadigmNotBound
	}

	t, _, err := s.findVisibleTemplateVersionByID(userID, *d.BoundDiagramTemplateVersionID)
	if err != nil {
		return nil, err
	}
	if t.DefaultVersionID == nil {
		return nil, ErrBindingDefaultVersionMissing
	}

	// 取默认版本
	var latestV models.DiagramTemplateVersion
	if err := s.db.First(&latestV, "id = ? AND template_id = ? AND status = ?",
		*t.DefaultVersionID, t.ID, models.DiagramTemplateStatusActive).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrBindingDefaultVersionMissing
		}
		return nil, err
	}

	if err := s.db.Model(d).Update("bound_diagram_template_version_id", latestV.ID).Error; err != nil {
		return nil, err
	}
	return s.GetDiagramParadigmBinding(diagramSetID, userID)
}

// LoadBoundParadigmBody 加载 DiagramSet 绑定的图范式版本 BodyMarkdown，
// 同时做引擎一致性校验（防漂移：跨引擎不注入）。
// 供 drawchat.Service 消费（ADR 0014 §三）。
//
// 参数 engine 是 drawchat 请求中的引擎名（小写比较）。
// 返回值：
//   - body     图范式 BodyMarkdown（非空则注入）
//   - engineOK 引擎一致则 true；false 时调用方不得注入（忽略图范式）
//   - err      DB / 查询错误
func (s *Service) LoadBoundParadigmBody(diagramSetID uuid.UUID, engine string) (body string, engineOK bool, err error) {
	var d models.DiagramSet
	if err := s.db.Select("id, engine, bound_diagram_template_version_id").
		First(&d, "id = ?", diagramSetID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", false, nil // 图不存在，安静忽略
		}
		return "", false, err
	}
	if d.BoundDiagramTemplateVersionID == nil {
		return "", false, nil // 未绑定
	}

	var v models.DiagramTemplateVersion
	if err := s.db.First(&v, "id = ? AND status = ?",
		*d.BoundDiagramTemplateVersionID, models.DiagramTemplateStatusActive).Error; err != nil {
		return "", false, nil // 版本失效，安静忽略
	}

	var t models.DiagramTemplate
	if err := s.db.First(&t, "id = ? AND status <> ?",
		v.TemplateID, models.DiagramTemplateStatusArchived).Error; err != nil {
		return "", false, nil
	}

	// 引擎一致性校验（防漂移）
	if !strings.EqualFold(strings.TrimSpace(d.Engine), strings.TrimSpace(t.Engine)) {
		return "", false, nil
	}
	// 再与请求引擎对比（双重防漂移：DB 图引擎 + 请求引擎均须一致）
	if !strings.EqualFold(strings.TrimSpace(engine), strings.TrimSpace(t.Engine)) {
		return "", false, nil
	}

	return strings.TrimSpace(v.BodyMarkdown), true, nil
}

// LoadParadigmVersionBody 按版本 ID 加载图范式 BodyMarkdown，
// 并校验 engine 一致性（防漂移：跨引擎不注入）。
// 供 drawchat.Service 消费（来自前端 @图范式 选中版本直接传 paradigm_version_id）。
func (s *Service) LoadParadigmVersionBody(versionID uuid.UUID, engine string) (body string, engineOK bool, err error) {
	var v models.DiagramTemplateVersion
	if err := s.db.First(&v, "id = ? AND status = ?",
		versionID, models.DiagramTemplateStatusActive).Error; err != nil {
		return "", false, nil
	}

	var t models.DiagramTemplate
	if err := s.db.First(&t, "id = ? AND status <> ?",
		v.TemplateID, models.DiagramTemplateStatusArchived).Error; err != nil {
		return "", false, nil
	}

	if !strings.EqualFold(strings.TrimSpace(engine), strings.TrimSpace(t.Engine)) {
		return "", false, nil
	}
	return strings.TrimSpace(v.BodyMarkdown), true, nil
}
