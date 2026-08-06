package diagramir

import (
	"context"
	"encoding/xml"
	"strings"
	"testing"
)

func TestLayoutAndRenderDrawioGolden(t *testing.T) {
	raw := []byte(`{
	  "type": "flowchart",
	  "direction": "LR",
	  "nodes": [
	    {"id": "start", "label": "开始", "shape": "start", "group": "g-input"},
	    {"id": "req", "label": "接收请求", "shape": "process", "group": "g-input"},
	    {"id": "auth", "label": "鉴权 & <校验> \"token\"", "shape": "decision", "group": "g-input", "style": {"fill": "#fff2cc", "stroke": "#d6b656"}},
	    {"id": "cache", "label": "读取缓存", "shape": "data", "group": "g-service"},
	    {"id": "db", "label": "主库", "shape": "db", "group": "g-service"},
	    {"id": "svc", "label": "业务服务", "shape": "component", "group": "g-service"},
	    {"id": "actor", "label": "用户", "shape": "actor"},
	    {"id": "audit", "label": "审计记录", "shape": "note"},
	    {"id": "fail", "label": "拒绝", "shape": "end"},
	    {"id": "ok", "label": "完成", "shape": "end"}
	  ],
	  "edges": [
	    {"from": "actor", "to": "start", "label": "提交", "kind": "arrow", "dir": "forward"},
	    {"from": "start", "to": "req", "label": "", "kind": "arrow", "dir": "forward"},
	    {"from": "req", "to": "auth", "label": "检查 & 转义", "kind": "arrow", "dir": "forward"},
	    {"from": "auth", "to": "fail", "label": "否", "kind": "dashed", "dir": "forward"},
	    {"from": "auth", "to": "cache", "label": "是", "kind": "arrow", "dir": "forward"},
	    {"from": "cache", "to": "svc", "label": "miss", "kind": "dependency", "dir": "forward"},
	    {"from": "svc", "to": "db", "label": "读写", "kind": "assoc", "dir": "both"},
	    {"from": "svc", "to": "audit", "label": "记录", "kind": "compose", "dir": "forward"},
	    {"from": "svc", "to": "ok", "label": "返回", "kind": "inherit", "dir": "forward"}
	  ],
	  "groups": [
	    {"id": "g-input", "label": "入口层", "members": ["start", "req", "auth"], "style": {"fill": "#f8f9fa"}},
	    {"id": "g-service", "label": "服务层", "members": ["cache", "db", "svc"], "style": {"stroke": "#82b366"}}
	  ]
	}`)

	ir, err := ParseAndValidateIR(raw)
	if err != nil {
		t.Fatalf("ParseAndValidateIR: %v", err)
	}
	lay, err := Layout(context.Background(), ir)
	if err != nil {
		t.Fatalf("Layout: %v", err)
	}
	out, err := RenderDrawio(ir, lay)
	if err != nil {
		t.Fatalf("RenderDrawio: %v", err)
	}

	if err := xml.Unmarshal([]byte(out), new(mxFile)); err != nil {
		t.Fatalf("rendered drawio XML is not well-formed: %v\n%s", err, out)
	}
	if strings.Contains(out, `geometry="`) {
		t.Fatalf("rendered drawio must not contain geometry attribute: %s", out)
	}
	for _, want := range []string{
		`鉴权 &amp; &lt;校验&gt; &quot;token&quot;`,
		`检查 &amp; 转义`,
	} {
		if !strings.Contains(out, want) {
			t.Fatalf("rendered drawio missing escaped text %q\n%s", want, out)
		}
	}

	doc := decodeMXFile(t, out)
	cells := doc.Diagrams[0].Model.Root.Cells
	vertexGeometry := 0
	coords := map[string]struct{}{}
	for _, c := range cells {
		if c.Vertex != "1" {
			continue
		}
		vertexGeometry++
		if c.Geometry == nil {
			t.Fatalf("vertex %s is missing mxGeometry child", c.ID)
		}
		if c.Geometry.As != "geometry" {
			t.Fatalf("vertex %s geometry as=%q, want geometry", c.ID, c.Geometry.As)
		}
		if c.Geometry.Width <= 0 || c.Geometry.Height <= 0 {
			t.Fatalf("vertex %s geometry size = %fx%f, want non-zero", c.ID, c.Geometry.Width, c.Geometry.Height)
		}
		coords[formatNumber(c.Geometry.X)+","+formatNumber(c.Geometry.Y)] = struct{}{}
	}
	if vertexGeometry != len(ir.Nodes) {
		t.Fatalf("vertex cell count = %d, want %d", vertexGeometry, len(ir.Nodes))
	}
	if len(coords) != len(ir.Nodes) {
		t.Fatalf("node coordinates are not distinct: unique=%d nodes=%d", len(coords), len(ir.Nodes))
	}
}

func TestParseAndValidateIRRejectsMissingEdgeNode(t *testing.T) {
	raw := []byte(`{
	  "type": "flowchart",
	  "direction": "TB",
	  "nodes": [{"id": "a", "label": "A", "shape": "weird"}],
	  "edges": [{"from": "a", "to": "missing", "kind": "unknown"}]
	}`)
	if _, err := ParseAndValidateIR(raw); err == nil {
		t.Fatal("ParseAndValidateIR err = nil, want missing node error")
	} else if !strings.Contains(err.Error(), "edges[0].to") || !strings.Contains(err.Error(), "missing") {
		t.Fatalf("error = %q, want actionable missing edge target", err)
	}
}

func TestParseAndValidateIRCoercesClosedEnumsAndSanitizesIDs(t *testing.T) {
	raw := []byte(`{
	  "type": "unknown",
	  "direction": "sideways",
	  "nodes": [{"id": "1 bad id", "label": "A", "shape": "strange"}, {"id": "b", "label": "B", "shape": "db"}],
	  "edges": [{"from": "1 bad id", "to": "b", "kind": "strange", "dir": "sideways"}]
	}`)
	ir, err := ParseAndValidateIR(raw)
	if err != nil {
		t.Fatalf("ParseAndValidateIR: %v", err)
	}
	if ir.Type != TypeGraph || ir.Direction != DirectionTB {
		t.Fatalf("type/direction = %s/%s, want graph/TB", ir.Type, ir.Direction)
	}
	if ir.Nodes[0].ID != "n_1_bad_id" || ir.Nodes[0].Shape != ShapeProcess {
		t.Fatalf("node normalized to id=%q shape=%q", ir.Nodes[0].ID, ir.Nodes[0].Shape)
	}
	if ir.Edges[0].From != "n_1_bad_id" || ir.Edges[0].Kind != EdgeKindArrow || ir.Edges[0].Dir != EdgeDirForward {
		t.Fatalf("edge normalized to from=%q kind=%q dir=%q", ir.Edges[0].From, ir.Edges[0].Kind, ir.Edges[0].Dir)
	}
}

type mxFile struct {
	Diagrams []mxDiagram `xml:"diagram"`
}

type mxDiagram struct {
	Model mxGraphModel `xml:"mxGraphModel"`
}

type mxGraphModel struct {
	Root mxRoot `xml:"root"`
}

type mxRoot struct {
	Cells []mxCell `xml:"mxCell"`
}

type mxCell struct {
	ID       string      `xml:"id,attr"`
	Vertex   string      `xml:"vertex,attr"`
	Geometry *mxGeometry `xml:"mxGeometry"`
}

type mxGeometry struct {
	X      float64 `xml:"x,attr"`
	Y      float64 `xml:"y,attr"`
	Width  float64 `xml:"width,attr"`
	Height float64 `xml:"height,attr"`
	As     string  `xml:"as,attr"`
}

func decodeMXFile(t *testing.T, raw string) mxFile {
	t.Helper()
	var doc mxFile
	if err := xml.Unmarshal([]byte(raw), &doc); err != nil {
		t.Fatalf("xml.Unmarshal: %v", err)
	}
	if len(doc.Diagrams) != 1 {
		t.Fatalf("diagram count = %d, want 1", len(doc.Diagrams))
	}
	return doc
}
