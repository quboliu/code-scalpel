package drawchat

import (
	"strings"
	"testing"
)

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
			v := ValidateSource("mermaid", tc.src)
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

func TestValidateSource_Mermaid_AcceptsValidHeaders(t *testing.T) {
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
			if v := ValidateSource("mermaid", tc.src); v != nil {
				t.Errorf("应接受但被拒：%+v", v)
			}
		})
	}
}

func TestValidateSource_Mermaid_RejectsUnknownHeader(t *testing.T) {
	v := ValidateSource("mermaid", "diagram\n    A --> B")
	if v == nil || v.Code != "missing_header" {
		t.Fatalf("应拒未知图类型头，得 %+v", v)
	}
}

func TestValidateSource_PlantUML(t *testing.T) {
	if v := ValidateSource("plantuml", "@startuml\nAlice -> Bob\n@enduml"); v != nil {
		t.Errorf("应接受合法 plantuml，得 %+v", v)
	}
	if v := ValidateSource("plantuml", "Alice -> Bob"); v == nil || v.Code != "missing_start" {
		t.Errorf("应拒缺 @start，得 %+v", v)
	}
	if v := ValidateSource("plantuml", "@startuml\nAlice -> Bob"); v == nil || v.Code != "missing_end" {
		t.Errorf("应拒缺 @end，得 %+v", v)
	}
}

func TestValidateSource_Graphviz(t *testing.T) {
	if v := ValidateSource("graphviz", "digraph G {\n    A -> B\n}"); v != nil {
		t.Errorf("应接受合法 digraph，得 %+v", v)
	}
	if v := ValidateSource("graphviz", "graph {\n    A -- B\n}"); v != nil {
		t.Errorf("应接受无名 graph，得 %+v", v)
	}
	if v := ValidateSource("graphviz", "strict digraph G { A -> B }"); v != nil {
		t.Errorf("应接受 strict digraph，得 %+v", v)
	}
	if v := ValidateSource("graphviz", "A -> B"); v == nil || v.Code != "missing_header" {
		t.Errorf("应拒缺 graph 头，得 %+v", v)
	}
}

func TestValidateSource_Markmap(t *testing.T) {
	if v := ValidateSource("markmap", "# 根\n## 分支\n- 子项"); v != nil {
		t.Errorf("应接受合法 markmap，得 %+v", v)
	}
	if v := ValidateSource("markmap", "- 一些列表\n- 没有标题"); v == nil || v.Code != "no_heading" {
		t.Errorf("应拒缺 # 标题，得 %+v", v)
	}
}

func TestValidateSource_Excalidraw(t *testing.T) {
	if v := ValidateSource("excalidraw", `{"type":"excalidraw","elements":[]}`); v != nil {
		t.Errorf("应接受合法 excalidraw JSON，得 %+v", v)
	}
	if v := ValidateSource("excalidraw", `not json`); v == nil || v.Code != "invalid_json" {
		t.Errorf("应拒非法 JSON，得 %+v", v)
	}
	if v := ValidateSource("excalidraw", `{"type":"other"}`); v == nil || v.Code != "wrong_type" {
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
	if v := ValidateSource("drawio", valid); v != nil {
		t.Errorf("应接受含 <mxGeometry> 子元素的合法 drawio，得 %+v", v)
	}
	if v := ValidateSource("drawio", `<mxfile><diagram id="1"><mxGraphModel/></diagram></mxfile>`); v != nil {
		t.Errorf("应接受空图 drawio（无顶点），得 %+v", v)
	}
	if v := ValidateSource("drawio", `<mxfile host="app.diagrams.net"><diagram/></mxfile>`); v != nil {
		t.Errorf("应接受带属性 mxfile，得 %+v", v)
	}
	if v := ValidateSource("drawio", `<diagram/>`); v == nil || v.Code != "missing_mxfile" {
		t.Errorf("应拒缺 mxfile，得 %+v", v)
	}

	// 几何写成属性 geometry="..." → 必拒（本期空画布的根因）。
	geomAttr := `<mxfile><diagram><mxGraphModel><root>` +
		`<mxCell id="0"/><mxCell id="1" parent="0"/>` +
		`<mxCell id="t1" parent="1" vertex="1" value="A" style="rounded=1;" geometry="x=280,y=10,w=400,h=40"/>` +
		`</root></mxGraphModel></diagram></mxfile>`
	if v := ValidateSource("drawio", geomAttr); v == nil || v.Code != "geometry_as_attr" {
		t.Fatalf("应拒 geometry=\"...\" 属性写法，得 %+v", v)
	} else if !strings.Contains(v.Hint, "<mxGeometry") {
		t.Errorf("hint 应指向 <mxGeometry> 子元素，得 %q", v.Hint)
	}

	// 有顶点但完全没有 <mxGeometry 子元素 → 必拒。
	noGeom := `<mxfile><diagram><mxGraphModel><root>` +
		`<mxCell id="0"/><mxCell id="1" parent="0"/>` +
		`<mxCell id="t1" parent="1" vertex="1" value="A" style="rounded=1;"/>` +
		`</root></mxGraphModel></diagram></mxfile>`
	if v := ValidateSource("drawio", noGeom); v == nil || v.Code != "missing_geometry" {
		t.Fatalf("应拒顶点缺 <mxGeometry> 子元素，得 %+v", v)
	}
}

func TestValidateSource_D2_AlwaysAccept(t *testing.T) {
	if v := ValidateSource("d2", "a -> b"); v != nil {
		t.Errorf("d2 本期不强校验，得 %+v", v)
	}
}

func TestValidateSource_Empty(t *testing.T) {
	if v := ValidateSource("mermaid", ""); v == nil || v.Code != "empty" {
		t.Errorf("空 source 应拒，得 %+v", v)
	}
	if v := ValidateSource("mermaid", "   \n  "); v == nil || v.Code != "empty" {
		t.Errorf("空白 source 应拒，得 %+v", v)
	}
}

func TestValidateSource_UnknownEngine_NoOp(t *testing.T) {
	if v := ValidateSource("nonexistent", "anything"); v != nil {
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
