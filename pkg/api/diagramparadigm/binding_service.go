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
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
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
	// UpstreamWithdrawn 借用的上游 public 图范式已撤回（unpublish）或删除，
	// 当前停留在 body 快照（Reference 兜底）。true 时 Template/Version 取自快照，
	// CanUpgrade 恒 false（无 live 上游可比对）。
	UpstreamWithdrawn bool `json:"upstream_withdrawn,omitempty"`
	// SnapshotVersionNo 快照所停留的版本号（UpstreamWithdrawn=true 时有值）。
	SnapshotVersionNo *int `json:"snapshot_version_no,omitempty"`
}

// unboundDiagramParadigmBindingResponse 返回未绑定状态响应。
func unboundDiagramParadigmBindingResponse() *DiagramParadigmBindingResponse {
	return &DiagramParadigmBindingResponse{Bound: false}
}

// withdrawnBindingResponse 返回「上游已撤回、停留快照」状态响应（借用兜底）。
// 仍 Bound=true（消费走快照），但无 live 上游可比对，CanUpgrade 恒 false。
func withdrawnBindingResponse(d *models.DiagramSet) *DiagramParadigmBindingResponse {
	return &DiagramParadigmBindingResponse{
		Bound:             true,
		BoundVersionID:    d.BoundDiagramTemplateVersionID.String(),
		CanUpgrade:        false,
		UpstreamWithdrawn: true,
		SnapshotVersionNo: d.BoundParadigmSnapshotVersionNo,
	}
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
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(d.OwnerID)) {
		return nil, ErrDiagramSetNotOwned
	}
	return &d, nil
}

// findVisibleTemplateVersionByID 查询绑定可见的图范式版本（含 template 头表）。
// 可见条件经 bindVisibleTemplate：visibility = 'public' 或 owner=userID，
// 且 status 未归档——即允许借用他人的 public 图范式（Reference 双轨）。
func (s *Service) findVisibleTemplateVersionByID(userID, versionID uuid.UUID) (*models.DiagramTemplate, *models.DiagramTemplateVersion, error) {
	var v models.DiagramTemplateVersion
	if err := s.db.First(&v, "id = ? AND status = ?", versionID, models.DiagramTemplateStatusActive).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrDiagramTemplateNotFound
		}
		return nil, nil, err
	}
	t, err := s.bindVisibleTemplate(userID, v.TemplateID)
	if err != nil {
		return nil, nil, err
	}
	if !diagramTemplateOwnedBy(userID, t) {
		if t.PublishedVersionID == nil || *t.PublishedVersionID != v.ID {
			return nil, nil, ErrDiagramTemplateNotFound
		}
	}
	return t, &v, nil
}

// buildBindingResponse 构造绑定响应（可升级状态计算）。
func (s *Service) buildBindingResponse(userID uuid.UUID, t *models.DiagramTemplate, v *models.DiagramTemplateVersion) *DiagramParadigmBindingResponse {
	tr := toTemplateResponse(t)
	vr := toVersionResponse(v)

	var targetVersionID *uuid.UUID
	if diagramTemplateOwnedBy(userID, t) {
		targetVersionID = t.DefaultVersionID
	} else {
		targetVersionID = t.PublishedVersionID
	}
	canUpgrade := targetVersionID != nil && *targetVersionID != v.ID

	return &DiagramParadigmBindingResponse{
		Bound:          true,
		BoundVersionID: v.ID.String(),
		Template:       &tr,
		Version:        &vr,
		CanUpgrade:     canUpgrade,
	}
}

// bindingSnapshotUpdates 构造「绑定版本 + body 快照」的字段更新。
// 快照在每次 set/upgrade 时刷新，用于上游 public 范式撤回/删除后的兜底消费。
func bindingSnapshotUpdates(t *models.DiagramTemplate, v *models.DiagramTemplateVersion) map[string]any {
	return map[string]any{
		"bound_diagram_template_version_id":  v.ID,
		"bound_paradigm_body_snapshot":       strings.TrimSpace(v.BodyMarkdown),
		"bound_paradigm_snapshot_engine":     strings.TrimSpace(t.Engine),
		"bound_paradigm_snapshot_version_no": v.VersionNo,
	}
}

// unbindClearUpdates 解绑时清空版本指针与快照。
func unbindClearUpdates() map[string]any {
	return map[string]any{
		"bound_diagram_template_version_id":  nil,
		"bound_paradigm_body_snapshot":       "",
		"bound_paradigm_snapshot_engine":     "",
		"bound_paradigm_snapshot_version_no": nil,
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
		// live 上游不可见（撤回 unpublish / 删除 / 归档）。
		// 借用且有快照 → 兜底「上游已撤回，停留快照」；否则视为未绑（不 500）。
		if strings.TrimSpace(d.BoundParadigmBodySnapshot) != "" {
			return withdrawnBindingResponse(d), nil
		}
		return unboundDiagramParadigmBindingResponse(), nil
	}
	return s.buildBindingResponse(userID, t, v), nil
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
		if err := s.db.Model(d).Updates(unbindClearUpdates()).Error; err != nil {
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

	// 写绑定版本 + body 快照（借用兜底）
	if err := s.db.Model(d).Updates(bindingSnapshotUpdates(t, v)).Error; err != nil {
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
	var targetVersionID *uuid.UUID
	if diagramTemplateOwnedBy(userID, t) {
		targetVersionID = t.DefaultVersionID
	} else {
		targetVersionID = t.PublishedVersionID
	}
	if targetVersionID == nil {
		return nil, ErrBindingDefaultVersionMissing
	}

	// owner 升级到编辑态默认版本；借用 public 升级到发布帧。
	var latestV models.DiagramTemplateVersion
	if err := s.db.First(&latestV, "id = ? AND template_id = ? AND status = ?",
		*targetVersionID, t.ID, models.DiagramTemplateStatusActive).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrBindingDefaultVersionMissing
		}
		return nil, err
	}

	if err := s.db.Model(d).Updates(bindingSnapshotUpdates(t, &latestV)).Error; err != nil {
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
	if err := s.db.Select("id, owner_id, engine, bound_diagram_template_version_id, "+
		"bound_paradigm_body_snapshot, bound_paradigm_snapshot_engine").
		First(&d, "id = ?", diagramSetID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", false, nil // 图不存在，安静忽略
		}
		return "", false, err
	}
	if d.BoundDiagramTemplateVersionID == nil {
		return "", false, nil // 未绑定
	}

	// live 路径：绑定版本 + 模板均可见时，引擎双校验后注入 live body。
	var v models.DiagramTemplateVersion
	if vErr := s.db.First(&v, "id = ? AND status = ?",
		*d.BoundDiagramTemplateVersionID, models.DiagramTemplateStatusActive).Error; vErr == nil {
		var t models.DiagramTemplate
		if tErr := s.db.First(&t, "id = ? AND status <> ?",
			v.TemplateID, models.DiagramTemplateStatusArchived).Error; tErr == nil {
			// 引擎一致性双重校验（DB 图引擎 + 请求引擎均须一致，防漂移）。
			// 引擎漂移时既不注入也不走快照（快照引擎同源，仍会被拦）。
			if t.OwnerID != d.OwnerID {
				if t.Visibility != models.DiagramTemplateVisibilityPublic ||
					t.PublishedVersionID == nil ||
					*t.PublishedVersionID != v.ID {
					return fallbackBoundParadigmSnapshot(&d, engine)
				}
			}
			if !strings.EqualFold(strings.TrimSpace(d.Engine), strings.TrimSpace(t.Engine)) ||
				!strings.EqualFold(strings.TrimSpace(engine), strings.TrimSpace(t.Engine)) {
				return "", false, nil
			}
			return strings.TrimSpace(v.BodyMarkdown), true, nil
		}
	}

	// 兜底：live 上游不可见（借用的 public 范式被撤回 unpublish / 删除 / 归档）
	// → 回落 body 快照（Reference 兜底，Q3），引擎仍须与请求 + 图一致。
	snap := strings.TrimSpace(d.BoundParadigmBodySnapshot)
	if snap == "" {
		return "", false, nil
	}
	snapEngine := strings.TrimSpace(d.BoundParadigmSnapshotEngine)
	if !strings.EqualFold(strings.TrimSpace(d.Engine), snapEngine) ||
		!strings.EqualFold(strings.TrimSpace(engine), snapEngine) {
		return "", false, nil
	}
	return snap, true, nil
}

func fallbackBoundParadigmSnapshot(d *models.DiagramSet, engine string) (string, bool, error) {
	snap := strings.TrimSpace(d.BoundParadigmBodySnapshot)
	if snap == "" {
		return "", false, nil
	}
	snapEngine := strings.TrimSpace(d.BoundParadigmSnapshotEngine)
	if !strings.EqualFold(strings.TrimSpace(d.Engine), snapEngine) ||
		!strings.EqualFold(strings.TrimSpace(engine), snapEngine) {
		return "", false, nil
	}
	return snap, true, nil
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
	if t.Visibility == models.DiagramTemplateVisibilityPublic {
		if t.PublishedVersionID == nil || *t.PublishedVersionID != v.ID {
			return "", false, nil
		}
	}

	if !strings.EqualFold(strings.TrimSpace(engine), strings.TrimSpace(t.Engine)) {
		return "", false, nil
	}
	return strings.TrimSpace(v.BodyMarkdown), true, nil
}
