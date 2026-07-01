package drawchat

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
)

// withFakeRenderValidator swaps renderValidator for the duration of a test,
// restoring it afterwards — the seam ValidateSource's real-render checks use
// instead of hitting real mermaid-renderer/d2-renderer/plantuml-server
// containers over the network (unavailable in the unit test sandbox).
func withFakeRenderValidator(t *testing.T, fn renderValidatorFunc) {
	t.Helper()
	prev := renderValidator
	renderValidator = fn
	t.Cleanup(func() { renderValidator = prev })
}

func TestValidateSource_Mermaid_RejectsSQLDDL(t *testing.T) {
	cases := []struct {
		name string
		src  string
	}{
		{"CREATE TABLE", "CREATE TABLE users (id int)"},
		{"ALTER TABLE", "ALTER TABLE orders ADD COLUMN status varchar(20)"},
		{"DROP TABLE", "DROP TABLE old_users;"},
		{"PRIMARY KEY (", "CREATE TABLE t (id int, PRIMARY KEY (id))"},
		{"混合 SQL", "erDiagram\nCREATE TABLE x"}, // 即使有 erDiagram 头但混了 SQL 也必须拒
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			v := ValidateSource(context.Background(), "mermaid", tc.src)
			if v == nil {
				t.Fatal("应拒绝 SQL DDL，但返回 nil")
			}
			if v.Code != "sql_ddl_in_mermaid" {
				t.Errorf("code 期望 sql_ddl_in_mermaid，得 %s", v.Code)
			}
			if !strings.Contains(v.Hint, "erDiagram") {
				t.Errorf("hint 应提示用 erDiagram，得 %q", v.Hint)
			}
		})
	}
}

// alwaysValidRenderValidator simulates a render backend that accepts
// everything — isolates tests that only care about the shallow pattern
// checks from real network calls to mermaid-renderer/d2-renderer/
// plantuml-server (unavailable in the unit test sandbox).
func alwaysValidRenderValidator(context.Context, string, string) error { return nil }

func TestValidateSource_Mermaid_AcceptsValidHeaders(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	cases := []struct {
		name string
		src  string
	}{
		{"erDiagram", "erDiagram\n    USER ||--o{ ORDER : 下单\n    USER { int id PK }"},
		{"flowchart TD", "flowchart TD\n    A --> B"},
		{"flowchart LR", "flowchart LR\n    A --> B"},
		{"sequenceDiagram", "sequenceDiagram\n    Alice->>Bob: Hi"},
		{"classDiagram", "classDiagram\n    class Foo"},
		{"stateDiagram-v2", "stateDiagram-v2\n    [*] --> Idle"},
		{"gantt", "gantt\n    title schedule"},
		{"pie", "pie\n    \"A\" : 50"},
		{"mindmap", "mindmap\n  root\n    A"},
		{"graph LR", "graph LR\n    A --> B"}, // mermaid 也接受 graph 旧关键字
		{"前置注释", "%% comment\nflowchart TD\n    A --> B"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if v := ValidateSource(context.Background(), "mermaid", tc.src); v != nil {
				t.Errorf("应接受但被拒：%+v", v)
			}
		})
	}
}

func TestValidateSource_Mermaid_RejectsUnknownHeader(t *testing.T) {
	v := ValidateSource(context.Background(), "mermaid", "diagram\n    A --> B")
	if v == nil || v.Code != "missing_header" {
		t.Fatalf("应拒未知图类型头，得 %+v", v)
	}
}

func TestValidateSource_PlantUML(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	if v := ValidateSource(context.Background(), "plantuml", "@startuml\nAlice -> Bob\n@enduml"); v != nil {
		t.Errorf("应接受合法 plantuml，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "plantuml", "Alice -> Bob"); v == nil || v.Code != "missing_start" {
		t.Errorf("应拒缺 @start，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "plantuml", "@startuml\nAlice -> Bob"); v == nil || v.Code != "missing_end" {
		t.Errorf("应拒缺 @end，得 %+v", v)
	}
}

func TestValidateSource_Graphviz(t *testing.T) {
	if v := ValidateSource(context.Background(), "graphviz", "digraph G {\n    A -> B\n}"); v != nil {
		t.Errorf("应接受合法 digraph，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "graphviz", "graph {\n    A -- B\n}"); v != nil {
		t.Errorf("应接受无名 graph，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "graphviz", "strict digraph G { A -> B }"); v != nil {
		t.Errorf("应接受 strict digraph，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "graphviz", "A -> B"); v == nil || v.Code != "missing_header" {
		t.Errorf("应拒缺 graph 头，得 %+v", v)
	}
}

func TestValidateSource_Markmap(t *testing.T) {
	if v := ValidateSource(context.Background(), "markmap", "# 根\n## 分支\n- 子项"); v != nil {
		t.Errorf("应接受合法 markmap，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "markmap", "- 一些列表\n- 没有标题"); v == nil || v.Code != "no_heading" {
		t.Errorf("应拒缺 # 标题，得 %+v", v)
	}
}

func TestValidateSource_Excalidraw(t *testing.T) {
	if v := ValidateSource(context.Background(), "excalidraw", `{"type":"excalidraw","elements":[]}`); v != nil {
		t.Errorf("应接受合法 excalidraw JSON，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "excalidraw", `not json`); v == nil || v.Code != "invalid_json" {
		t.Errorf("应拒非法 JSON，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "excalidraw", `{"type":"other"}`); v == nil || v.Code != "wrong_type" {
		t.Errorf("应拒 wrong type，得 %+v", v)
	}
}

func TestValidateSource_Drawio(t *testing.T) {
	// 含 <mxGeometry> 子元素的完整正确样本（顶点 + 连线）必须接受。
	valid := `<mxfile host="app.diagrams.net"><diagram id="d1" name="Page-1"><mxGraphModel><root>` +
		`<mxCell id="0"/><mxCell id="1" parent="0"/>` +
		`<mxCell id="n1" parent="1" vertex="1" value="A" style="rounded=1;"><mxGeometry x="40" y="40" width="120" height="50" as="geometry"/></mxCell>` +
		`<mxCell id="n2" parent="1" vertex="1" value="B" style="rounded=0;"><mxGeometry x="40" y="160" width="120" height="50" as="geometry"/></mxCell>` +
		`<mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="endArrow=block;"><mxGeometry relative="1" as="geometry"/></mxCell>` +
		`</root></mxGraphModel></diagram></mxfile>`
	if v := ValidateSource(context.Background(), "drawio", valid); v != nil {
		t.Errorf("应接受含 <mxGeometry> 子元素的合法 drawio，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "drawio", `<mxfile><diagram id="1"><mxGraphModel/></diagram></mxfile>`); v != nil {
		t.Errorf("应接受空图 drawio（无顶点），得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "drawio", `<mxfile host="app.diagrams.net"><diagram/></mxfile>`); v != nil {
		t.Errorf("应接受带属性 mxfile，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "drawio", `<diagram/>`); v == nil || v.Code != "missing_mxfile" {
		t.Errorf("应拒缺 mxfile，得 %+v", v)
	}

	// 几何写成属性 geometry="..." → 必拒（本期空画布的根因）。
	geomAttr := `<mxfile><diagram><mxGraphModel><root>` +
		`<mxCell id="0"/><mxCell id="1" parent="0"/>` +
		`<mxCell id="t1" parent="1" vertex="1" value="A" style="rounded=1;" geometry="x=280,y=10,w=400,h=40"/>` +
		`</root></mxGraphModel></diagram></mxfile>`
	if v := ValidateSource(context.Background(), "drawio", geomAttr); v == nil || v.Code != "geometry_as_attr" {
		t.Fatalf("应拒 geometry=\"...\" 属性写法，得 %+v", v)
	} else if !strings.Contains(v.Hint, "<mxGeometry") {
		t.Errorf("hint 应指向 <mxGeometry> 子元素，得 %q", v.Hint)
	}

	// 有顶点但完全没有 <mxGeometry 子元素 → 必拒。
	noGeom := `<mxfile><diagram><mxGraphModel><root>` +
		`<mxCell id="0"/><mxCell id="1" parent="0"/>` +
		`<mxCell id="t1" parent="1" vertex="1" value="A" style="rounded=1;"/>` +
		`</root></mxGraphModel></diagram></mxfile>`
	if v := ValidateSource(context.Background(), "drawio", noGeom); v == nil || v.Code != "missing_geometry" {
		t.Fatalf("应拒顶点缺 <mxGeometry> 子元素，得 %+v", v)
	}
}

// TestValidateSource_D2_NoShallowRulesGoesStraightToRender confirms d2 (which
// has no shallow pattern rules, only real-render validation) accepts content
// the render backend accepts.
func TestValidateSource_D2_NoShallowRulesGoesStraightToRender(t *testing.T) {
	withFakeRenderValidator(t, alwaysValidRenderValidator)
	if v := ValidateSource(context.Background(), "d2", "a -> b"); v != nil {
		t.Errorf("应接受渲染服务判定合法的 d2 源码，得 %+v", v)
	}
}

// ---- real-render validate+repair: 4xx / 5xx distinction ----
//
// These mock the render backend at the renderValidator seam (the task spec
// explicitly allows "一个可控的本地 mock" for this) rather than hitting real
// mermaid-renderer/d2-renderer/plantuml-server containers, which are not
// reachable from the unit test sandbox.

// TestValidateSource_RenderBackend4xxIsGenuineSyntaxError confirms a renderer
// 4xx (real syntax error) is surfaced as a Violation carrying the backend's
// diagnostic — this is the general mechanism that would have caught the
// live-reproduced note[A] accident had it existed before.
func TestValidateSource_RenderBackend4xxIsGenuineSyntaxError(t *testing.T) {
	withFakeRenderValidator(t, func(context.Context, string, string) error {
		return errors.New("Parse error on line 15: unexpected token NOTE")
	})
	v := ValidateSource(context.Background(), "mermaid", "flowchart TD\nA-->B")
	if v == nil {
		t.Fatal("渲染服务 4xx 应判定为源码非法，但返回 nil")
	}
	if v.Code != "render_syntax_error" {
		t.Errorf("code 期望 render_syntax_error，得 %s", v.Code)
	}
	if !strings.Contains(v.Hint, "Parse error on line 15") {
		t.Errorf("hint 应带出渲染服务的错误信息，得 %q", v.Hint)
	}
}

// TestValidateSource_RenderBackendUnavailableDoesNotRejectContent confirms a
// 5xx/network failure (backend down, not the source's fault) is treated as
// "skip validation" — must NOT reject the user's legitimate content.
func TestValidateSource_RenderBackendUnavailableDoesNotRejectContent(t *testing.T) {
	withFakeRenderValidator(t, func(context.Context, string, string) error {
		return diagramsets.ErrRenderBackendUnavailable
	})
	if v := ValidateSource(context.Background(), "mermaid", "flowchart TD\nA-->B"); v != nil {
		t.Fatalf("渲染服务暂时不可用不应拒绝合法内容，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "d2", "a -> b"); v != nil {
		t.Fatalf("渲染服务暂时不可用不应拒绝合法内容，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "plantuml", "@startuml\nAlice -> Bob\n@enduml"); v != nil {
		t.Fatalf("渲染服务暂时不可用不应拒绝合法内容，得 %+v", v)
	}
}

// TestValidateSource_Mermaid_ReproducesNoteBugAccident reproduces the actual
// live incident: `note[A] : "..."` is valid nowhere except sequenceDiagram,
// but it passes every shallow pattern check (has a flowchart header, is not
// SQL DDL) — only a real render pass catches it. The fake renderValidator
// plays the mermaid-renderer's role locally.
func TestValidateSource_Mermaid_ReproducesNoteBugAccident(t *testing.T) {
	withFakeRenderValidator(t, func(_ context.Context, engine, source string) error {
		if strings.Contains(source, "note[") {
			return errors.New(`Mermaid 解析错误：Parse error on line 15: ... --> F    note[A] : "记录订单信息并进入系统"`)
		}
		return nil
	})
	bugSrc := "flowchart TD\n    A[录入订单] --> B[校验] --> F[归档]\n" +
		`    note[A] : "记录订单信息并进入系统"`
	v := ValidateSource(context.Background(), "mermaid", bugSrc)
	if v == nil {
		t.Fatal("note[A] 这种非法 mermaid 构造必须被真实渲染校验识别为语法错误，但通过了")
	}
	if v.Code != "render_syntax_error" {
		t.Errorf("code 期望 render_syntax_error，得 %s", v.Code)
	}
	if !strings.Contains(v.Hint, "note[A]") {
		t.Errorf("hint 应带出渲染服务对 note[A] 的诊断信息，得 %q", v.Hint)
	}

	// 修复后（去掉非法 note 构造）必须通过。
	fixedSrc := "flowchart TD\n    A[录入订单: 记录订单信息并进入系统] --> B[校验] --> F[归档]"
	if v := ValidateSource(context.Background(), "mermaid", fixedSrc); v != nil {
		t.Fatalf("修复后的合法 mermaid 源码不应再被拒绝，得 %+v", v)
	}
}

func TestValidateSource_Empty(t *testing.T) {
	if v := ValidateSource(context.Background(), "mermaid", ""); v == nil || v.Code != "empty" {
		t.Errorf("空 source 应拒，得 %+v", v)
	}
	if v := ValidateSource(context.Background(), "mermaid", "   \n  "); v == nil || v.Code != "empty" {
		t.Errorf("空白 source 应拒，得 %+v", v)
	}
}

func TestValidateSource_UnknownEngine_NoOp(t *testing.T) {
	if v := ValidateSource(context.Background(), "nonexistent", "anything"); v != nil {
		t.Errorf("未知引擎不应触发校验，得 %+v", v)
	}
}

func TestFirstNLines(t *testing.T) {
	s := "a\nb\nc\nd\ne"
	if got := firstNLines(s, 3); got != "a\nb\nc\n..." {
		t.Errorf("got %q", got)
	}
	if got := firstNLines(s, 10); got != s {
		t.Errorf("超长 n 应返回原值，got %q", got)
	}
	if got := firstNLines(s, 0); got != "" {
		t.Errorf("n=0 应返回空，got %q", got)
	}
}
