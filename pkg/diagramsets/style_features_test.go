package diagramsets

import (
	"strings"
	"testing"
)

// Exercises the 6-engine heuristic style fingerprint extractor. Each case
// asserts the per-engine signal that should always appear in the output —
// not the full string, because future tweaks to delimiters or key order are
// allowed without breaking call sites (the fingerprint is consumed as
// embedding input, not parsed).
func TestExtractStyleFingerprint(t *testing.T) {
	cases := []struct {
		name      string
		engine    string
		source    string
		wantParts []string
	}{
		{
			name:      "mermaid: direction + classDefs + theme",
			engine:    "mermaid",
			source:    "%%{init: {\"theme\": \"dark\"}}%%\nflowchart LR\n  A --> B\n  classDef red fill:#f00\n  classDef blue fill:#00f\n",
			wantParts: []string{"engine=mermaid", "direction=LR", "classDefs=2", "theme=dark"},
		},
		{
			name:   "plantuml: start directive + theme + skinparam",
			engine: "plantuml",
			source: "@startuml\n!theme cerulean\nskinparam monochrome true\nskinparam backgroundColor #eee\nAlice -> Bob: hi\n@enduml",
			// startRe matches `@start(uml)` — type is "uml"
			wantParts: []string{"engine=plantuml", "type=uml", "theme=cerulean", "skinparams=backgroundcolor,monochrome"},
		},
		{
			name:      "graphviz: digraph + rankdir + shapes",
			engine:    "graphviz",
			source:    "digraph G {\n  rankdir=LR;\n  A [shape=box];\n  B [shape=ellipse];\n  A -> B [color=red];\n}",
			wantParts: []string{"engine=graphviz", "type=digraph", "rankdir=LR", "shapes=box,ellipse", "colorAttrs=1"},
		},
		{
			name:      "d2: shapes + style props + connections",
			engine:    "d2",
			source:    "input -> validate -> output\ninput: { shape: cylinder }\nvalidate.style.fill: \"#fee\"\n",
			wantParts: []string{"engine=d2", "shapes=cylinder", "styleProps=fill", "connections=2"},
		},
		{
			name:      "excalidraw: elements + strokes + fills",
			engine:    "excalidraw",
			source:    `{"elements":[{"type":"rectangle","strokeColor":"#000","backgroundColor":"#fee","roughness":1},{"type":"arrow","strokeColor":"#333","backgroundColor":"transparent","roughness":0}]}`,
			wantParts: []string{"engine=excalidraw", "elements=2", "strokes=", "fills=", "roughness="},
		},
		{
			name:      "drawio: cells + style props",
			engine:    "drawio",
			source:    `<mxfile><mxCell id="1" style="shape=mxgraph.cisco;rounded=1;fillColor=#fff"/><mxCell id="2" style="rounded=0;strokeColor=#000"/></mxfile>`,
			wantParts: []string{"engine=drawio", "cells=2", "styleProps="},
		},
		{
			name:      "markmap: heading depth + list items",
			engine:    "markmap",
			source:    "# Root\n## Branch A\n- leaf1\n- leaf2\n### Sub\n1. ordered\n",
			wantParts: []string{"engine=markmap", "headingDepth=3", "listItems=3"},
		},
		{
			name:      "unknown engine falls back to just engine= tag",
			engine:    "unknownEngine",
			source:    "anything",
			wantParts: []string{"engine=unknownEngine"},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			fp := ExtractStyleFingerprint(tc.engine, tc.source)
			for _, want := range tc.wantParts {
				if !strings.Contains(fp, want) {
					t.Errorf("fingerprint missing %q\n  got: %s", want, fp)
				}
			}
		})
	}
}

func TestExtractStyleFingerprint_Stable(t *testing.T) {
	// Determinism is a load-bearing property: the same input must produce the
	// same vector, otherwise re-indexing churns embeddings on no real change.
	source := "digraph G { rankdir=TB; A [shape=ellipse]; B [shape=box]; A -> B; B -> A; }"
	a := ExtractStyleFingerprint("graphviz", source)
	b := ExtractStyleFingerprint("graphviz", source)
	if a != b {
		t.Errorf("expected stable output; got\n  a=%q\n  b=%q", a, b)
	}
}
