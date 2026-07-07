package diagramparadigm

// binding_service_test.go 测试绑定引擎一致性校验 + owner 隔离。
// task 202606012100-phase-c-aggregation（Slice 3）

import (
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// makeParadigmPublic 将图范式置为 public（模拟作者发布到 Market）。
func makeParadigmPublic(t *testing.T, svc *Service, db *gorm.DB, templateID string) {
	t.Helper()
	var tmpl models.DiagramTemplate
	if err := db.First(&tmpl, "id = ?", templateID).Error; err != nil {
		t.Fatalf("load template for publish: %v", err)
	}
	if _, err := svc.PublishParadigm(tmpl.OwnerID, tmpl.ID); err != nil {
		t.Fatalf("makeParadigmPublic: %v", err)
	}
}

// withdrawParadigm 将图范式撤回为 private（模拟作者 unpublish）。
func withdrawParadigm(t *testing.T, svc *Service, db *gorm.DB, templateID string) {
	t.Helper()
	var tmpl models.DiagramTemplate
	if err := db.First(&tmpl, "id = ?", templateID).Error; err != nil {
		t.Fatalf("load template for unpublish: %v", err)
	}
	if _, err := svc.UnpublishParadigm(tmpl.OwnerID, tmpl.ID); err != nil {
		t.Fatalf("withdrawParadigm: %v", err)
	}
}

// ---------- SetDiagramParadigmBinding ----------

// TestSetBinding_SameEngine_Success 同引擎绑定应成功。
func TestSetBinding_SameEngine_Success(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// 创建一个 mermaid 图范式
	paradigm, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "Mermaid 测试范式",
		Engine:       "mermaid",
		BodyMarkdown: "# Mermaid\n## ① 画到什么程度\ntest\n## ④ 能力边界\ntest",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := paradigm.Versions[0].ID

	// 创建一个 mermaid 图
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", userID)

	// 绑定
	resp, err := svc.SetDiagramParadigmBinding(diagramSet.ID, userID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	})
	if err != nil {
		t.Fatalf("SetDiagramParadigmBinding same engine: %v", err)
	}
	if !resp.Bound {
		t.Fatal("expected bound=true")
	}
	if resp.BoundVersionID != versionID {
		t.Fatalf("bound_version_id = %q, want %q", resp.BoundVersionID, versionID)
	}
}

// TestSetBinding_CrossEngine_400 跨引擎绑定应返回 ErrBindingEngineMismatch（防漂移第一闸）。
func TestSetBinding_CrossEngine_400(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// graphviz 图范式
	paradigm, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "Graphviz 测试范式",
		Engine:       "graphviz",
		BodyMarkdown: "# Graphviz\n## ① 画到什么程度\ntest",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := paradigm.Versions[0].ID

	// mermaid 图（引擎不一致）
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", userID)

	_, err = svc.SetDiagramParadigmBinding(diagramSet.ID, userID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	})
	if !errors.Is(err, ErrBindingEngineMismatch) {
		t.Fatalf("cross-engine binding err = %v, want ErrBindingEngineMismatch", err)
	}
}

// TestSetBinding_OtherUserDiagram_NotFound 其他用户的图应返回 ErrDiagramSetNotOwned。
func TestSetBinding_OtherUserDiagram_NotFound(t *testing.T) {
	db := newTestDB(t)
	ownerID := uuid.New()
	attackerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	paradigm, err := svc.CreateParadigm(ownerID, CreateParadigmRequest{
		Name:         "范式",
		Engine:       "mermaid",
		BodyMarkdown: "# test",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := paradigm.Versions[0].ID

	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", ownerID)

	_, err = svc.SetDiagramParadigmBinding(diagramSet.ID, attackerID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	})
	if !errors.Is(err, ErrDiagramSetNotOwned) {
		t.Fatalf("attacker binding err = %v, want ErrDiagramSetNotOwned", err)
	}
}

// TestSetBinding_Unbind 传空串解绑应成功返回 bound=false。
func TestSetBinding_Unbind(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	paradigm, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "范式",
		Engine:       "mermaid",
		BodyMarkdown: "# test",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := paradigm.Versions[0].ID
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", userID)

	// 先绑定
	if _, err := svc.SetDiagramParadigmBinding(diagramSet.ID, userID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	}); err != nil {
		t.Fatalf("bind: %v", err)
	}

	// 解绑（空串）
	empty := ""
	resp, err := svc.SetDiagramParadigmBinding(diagramSet.ID, userID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &empty,
	})
	if err != nil {
		t.Fatalf("unbind: %v", err)
	}
	if resp.Bound {
		t.Fatal("expected bound=false after unbind")
	}
}

// ---------- Reference 借用（task 202606021800） ----------

// TestSetBinding_BorrowOtherUserPublic_Success 借用他人 public 图范式应成功，并写 body 快照。
func TestSetBinding_BorrowOtherUserPublic_Success(t *testing.T) {
	db := newTestDB(t)
	authorID := uuid.New()
	borrowerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	body := "# Mermaid 借用范式\n## ① 画到什么程度\n核心\n## ④ 能力边界\n无三维"
	paradigm, err := svc.CreateParadigm(authorID, CreateParadigmRequest{
		Name:         "作者的 Mermaid 范式",
		Engine:       "mermaid",
		BodyMarkdown: body,
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	makeParadigmPublic(t, svc, db, paradigm.Template.ID)
	versionID := paradigm.Versions[0].ID

	// 借用者把作者的 public 范式绑到自己的同引擎图
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", borrowerID)
	resp, err := svc.SetDiagramParadigmBinding(diagramSet.ID, borrowerID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	})
	if err != nil {
		t.Fatalf("borrow public paradigm: %v", err)
	}
	if !resp.Bound || resp.BoundVersionID != versionID {
		t.Fatalf("expected bound to %q, got bound=%v ver=%q", versionID, resp.Bound, resp.BoundVersionID)
	}

	// 快照应已写入
	var d models.DiagramSet
	if err := db.First(&d, "id = ?", diagramSet.ID).Error; err != nil {
		t.Fatalf("reload diagram: %v", err)
	}
	if strings.TrimSpace(d.BoundParadigmBodySnapshot) != strings.TrimSpace(body) {
		t.Fatalf("snapshot body mismatch:\ngot:  %q\nwant: %q", d.BoundParadigmBodySnapshot, body)
	}
	if !strings.EqualFold(d.BoundParadigmSnapshotEngine, "mermaid") {
		t.Fatalf("snapshot engine = %q, want mermaid", d.BoundParadigmSnapshotEngine)
	}
}

// TestSetBinding_BorrowOtherUserPrivate_NotFound 借用他人私有图范式应 404（不泄漏）。
func TestSetBinding_BorrowOtherUserPrivate_NotFound(t *testing.T) {
	db := newTestDB(t)
	authorID := uuid.New()
	borrowerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	paradigm, err := svc.CreateParadigm(authorID, CreateParadigmRequest{
		Name:         "作者私有范式",
		Engine:       "mermaid",
		BodyMarkdown: "# private",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	// 不发布，保持 private
	versionID := paradigm.Versions[0].ID

	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", borrowerID)
	_, err = svc.SetDiagramParadigmBinding(diagramSet.ID, borrowerID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	})
	if !errors.Is(err, ErrDiagramTemplateNotFound) {
		t.Fatalf("borrow private err = %v, want ErrDiagramTemplateNotFound", err)
	}
}

// TestBinding_UpstreamWithdrawn_SnapshotFallback 借用后上游撤回，
// GetBinding 应报 UpstreamWithdrawn，LoadBoundParadigmBody 应回落快照。
func TestBinding_UpstreamWithdrawn_SnapshotFallback(t *testing.T) {
	db := newTestDB(t)
	authorID := uuid.New()
	borrowerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	body := "# 借用范式\n## ① 画到什么程度\n核心\n## ④ 能力边界\n无"
	paradigm, err := svc.CreateParadigm(authorID, CreateParadigmRequest{
		Name:         "可撤回范式",
		Engine:       "mermaid",
		BodyMarkdown: body,
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	makeParadigmPublic(t, svc, db, paradigm.Template.ID)
	versionID := paradigm.Versions[0].ID

	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", borrowerID)
	if _, err := svc.SetDiagramParadigmBinding(diagramSet.ID, borrowerID, DiagramParadigmBindingRequest{
		ParadigmVersionID: &versionID,
	}); err != nil {
		t.Fatalf("borrow: %v", err)
	}

	// 撤回（作者 unpublish → private）
	withdrawParadigm(t, svc, db, paradigm.Template.ID)

	// GetBinding：借用者视角，live 不可见但有快照 → UpstreamWithdrawn
	resp, err := svc.GetDiagramParadigmBinding(diagramSet.ID, borrowerID)
	if err != nil {
		t.Fatalf("GetBinding after withdraw: %v", err)
	}
	if !resp.Bound || !resp.UpstreamWithdrawn {
		t.Fatalf("expected bound+withdrawn, got bound=%v withdrawn=%v", resp.Bound, resp.UpstreamWithdrawn)
	}
	if resp.CanUpgrade {
		t.Fatal("withdrawn binding must not be upgradable")
	}

	// LoadBoundParadigmBody：回落快照
	loaded, ok, err := svc.LoadBoundParadigmBody(diagramSet.ID, "mermaid")
	if err != nil {
		t.Fatalf("LoadBoundParadigmBody after withdraw: %v", err)
	}
	if !ok {
		t.Fatal("expected snapshot fallback ok=true after withdraw")
	}
	if strings.TrimSpace(loaded) != strings.TrimSpace(body) {
		t.Fatalf("snapshot fallback body mismatch:\ngot:  %q\nwant: %q", loaded, body)
	}

	// 跨引擎请求即使有快照也不注入（防漂移）
	if _, ok, _ := svc.LoadBoundParadigmBody(diagramSet.ID, "graphviz"); ok {
		t.Fatal("cross-engine request must not inject snapshot")
	}
}

// ---------- LoadParadigmVersionBody ----------

// TestLoadParadigmVersionBody_SameEngine 同引擎加载应返回 body。
func TestLoadParadigmVersionBody_SameEngine(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	want := "# Mermaid 范式内容\n## ① 画到什么程度\n核心节点\n## ④ 能力边界\nmermaid 不支持三维图"
	paradigm, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "Mermaid 范式",
		Engine:       "mermaid",
		BodyMarkdown: want,
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := uuid.MustParse(paradigm.Versions[0].ID)

	body, ok, err := svc.LoadParadigmVersionBody(versionID, "mermaid")
	if err != nil {
		t.Fatalf("LoadParadigmVersionBody: %v", err)
	}
	if !ok {
		t.Fatal("expected ok=true for same engine")
	}
	if strings.TrimSpace(body) != strings.TrimSpace(want) {
		t.Fatalf("body mismatch:\ngot:  %q\nwant: %q", body, want)
	}
}

// TestLoadParadigmVersionBody_CrossEngine 跨引擎加载应返回 ok=false（不注入）。
func TestLoadParadigmVersionBody_CrossEngine(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	paradigm, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "Graphviz 范式",
		Engine:       "graphviz",
		BodyMarkdown: "# Graphviz 范式内容",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := uuid.MustParse(paradigm.Versions[0].ID)

	body, ok, err := svc.LoadParadigmVersionBody(versionID, "mermaid") // 引擎不一致
	if err != nil {
		t.Fatalf("LoadParadigmVersionBody cross engine: %v", err)
	}
	if ok || body != "" {
		t.Fatalf("cross engine should return ok=false/empty, got ok=%v body=%q", ok, body)
	}
}
