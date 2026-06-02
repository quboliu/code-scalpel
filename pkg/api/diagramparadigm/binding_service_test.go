package diagramparadigm

// binding_service_test.go 测试绑定引擎一致性校验 + owner 隔离。
// task 202606012100-phase-c-aggregation（Slice 3）

import (
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// ---------- SetDiagramParadigmBinding ----------

// TestSetBinding_SameEngine_Success 同引擎绑定应成功。
func TestSetBinding_SameEngine_Success(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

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
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", &userID)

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
	svc := NewService(db)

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
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", &userID)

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
	svc := NewService(db)

	paradigm, err := svc.CreateParadigm(ownerID, CreateParadigmRequest{
		Name:         "范式",
		Engine:       "mermaid",
		BodyMarkdown: "# test",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := paradigm.Versions[0].ID

	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", &ownerID)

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
	svc := NewService(db)

	paradigm, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "范式",
		Engine:       "mermaid",
		BodyMarkdown: "# test",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	versionID := paradigm.Versions[0].ID
	diagramSet := seedDiagramSet(t, db, "mermaid", "graph LR; A-->B", &userID)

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

// ---------- LoadParadigmVersionBody ----------

// TestLoadParadigmVersionBody_SameEngine 同引擎加载应返回 body。
func TestLoadParadigmVersionBody_SameEngine(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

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
	svc := NewService(db)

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
