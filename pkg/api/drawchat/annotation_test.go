package drawchat

import (
	"strings"
	"testing"
)

const annotationTestDrawioXML = `<mxfile host="app.diagrams.net"><diagram id="d1" name="Page-1"><mxGraphModel><root>
<mxCell id="0"/>
<mxCell id="1" parent="0"/>
<mxCell id="n1" value="Optimizer&lt;br&gt;&lt;b&gt;Core&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="120" y="80" width="160" height="80" as="geometry"/></mxCell>
<mxCell id="n2" value="Planner &amp;amp; Router" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="360" y="80" width="160" height="80" as="geometry"/></mxCell>
<mxCell id="e1" value="ignore edge label" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry"/></mxCell>
<mxCell id="grp" value="Group&lt;i&gt;A&lt;/i&gt;" style="group;html=1;" vertex="1" parent="1"><mxGeometry x="10" y="10" width="50" height="50" as="geometry"/></mxCell>
<mxCell id="child" value="Child" vertex="1" parent="grp"><mxGeometry x="20" y="20" width="20" height="20" as="geometry"/></mxCell>
<mxCell id="empty" value="" vertex="1" parent="1"><mxGeometry x="0" y="0" width="10" height="10" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`

func TestParseDrawioCells(t *testing.T) {
	cells := parseDrawioCells(annotationTestDrawioXML)
	if _, ok := cells["0"]; ok {
		t.Fatalf("root cell 0 should be excluded")
	}
	if _, ok := cells["1"]; ok {
		t.Fatalf("root cell 1 should be excluded")
	}
	if got := cells["n1"]; got != (drawioCell{ID: "n1", Label: "Optimizer Core", Kind: "vertex"}) {
		t.Fatalf("n1 = %+v", got)
	}
	if got := cells["n2"]; got != (drawioCell{ID: "n2", Label: "Planner & Router", Kind: "vertex"}) {
		t.Fatalf("n2 = %+v", got)
	}
	if got := cells["e1"]; got != (drawioCell{ID: "e1", Label: "ignore edge label", Kind: "edge"}) {
		t.Fatalf("e1 = %+v", got)
	}
	if got := cells["grp"]; got != (drawioCell{ID: "grp", Label: "GroupA", Kind: "group"}) {
		t.Fatalf("grp = %+v", got)
	}
	if got := cells["empty"]; got != (drawioCell{ID: "empty", Label: "", Kind: "vertex"}) {
		t.Fatalf("empty = %+v", got)
	}
}

func TestBuildAnnotationGroundingDrawioWithTargets(t *testing.T) {
	got := buildAnnotationGrounding(Request{
		Engine: "drawio",
		Source: annotationTestDrawioXML,
		Annotations: []AnnotationInput{{
			Kind:    "marquee",
			Region:  &AnnotationRect{X: 0.1, Y: 0.1, W: 0.2, H: 0.15},
			Comment: "这个是啥意思",
			Targets: []AnnotationTarget{{CellID: "n1", CellKind: "vertex", Confidence: 0.9}},
		}},
	})

	for _, want := range []string{
		annotationGroundingPrefix,
		"hard-scope",
		"**命中节点（权威）**",
		"cell_id=`n1` label=`Optimizer Core` [vertex]",
		"这是用户精确框选命中的元素，请按 cell id 定位修改",
		"#1 [框选区域] 命中 cell_id=`n1`",
		"批注：这个是啥意思",
	} {
		if !strings.Contains(got, want) {
			t.Fatalf("grounding missing %q:\n%s", want, got)
		}
	}
	for _, forbidden := range []string{
		"当前图节点（id：label）",
		"n2：Planner & Router",
		"x10%",
		"左上",
		"20%×15%",
	} {
		if strings.Contains(got, forbidden) {
			t.Fatalf("grounding should not contain %q:\n%s", forbidden, got)
		}
	}
}

func TestBuildAnnotationGroundingDrawioWithoutTargetsFailsLoud(t *testing.T) {
	got := buildAnnotationGrounding(Request{
		Engine: "drawio",
		Source: annotationTestDrawioXML,
		Annotations: []AnnotationInput{{
			Kind:    "marquee",
			Region:  &AnnotationRect{X: 0.1, Y: 0.1, W: 0.2, H: 0.15},
			Comment: "这个是啥意思",
		}},
	})

	if !strings.Contains(got, "未能精确解析框选命中的元素，请让用户重选/点选具体节点") {
		t.Fatalf("grounding should fail loud:\n%s", got)
	}
	for _, forbidden := range []string{
		"当前图节点（id：label）",
		"n1：Optimizer Core",
		"x10%",
		"左上",
		"20%×15%",
	} {
		if strings.Contains(got, forbidden) {
			t.Fatalf("grounding should not contain %q:\n%s", forbidden, got)
		}
	}
}
