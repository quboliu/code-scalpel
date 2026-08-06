package diagramsets

import (
	"reflect"
	"sort"
	"testing"
)

func TestHeuristicTags_Mermaid(t *testing.T) {
	cases := []struct {
		name   string
		source string
		want   []string
	}{
		{"flowchart top-down", "flowchart TD\n  A --> B", []string{"flowchart", "mermaid"}},
		{"flowchart via graph alias", "graph LR\n  A --> B", []string{"flowchart", "mermaid"}},
		{"sequence", "sequenceDiagram\n  A->>B: hi", []string{"mermaid", "sequence"}},
		{"class", "classDiagram\nclass A", []string{"class", "mermaid"}},
		{"stateDiagram-v2", "stateDiagram-v2\n  [*] --> A", []string{"mermaid", "state"}},
		{"er", "erDiagram\n  USER ||--o{ ORDER : places", []string{"er", "mermaid"}},
		{"gantt", "gantt\n  title X", []string{"gantt", "mermaid"}},
		{"pie", "pie title X\n  \"a\" : 30", []string{"mermaid", "pie"}},
		{"mindmap", "mindmap\n  root", []string{"mermaid", "mindmap"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := HeuristicTags("mermaid", tc.source)
			sort.Strings(got)
			sort.Strings(tc.want)
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestHeuristicTags_PlantUML(t *testing.T) {
	cases := []struct {
		name   string
		source string
		// All expected tags including engine name
		want []string
	}{
		{
			name:   "@startuml with participant → sequence (secondary detection)",
			source: "@startuml\nparticipant A\nparticipant B\nA -> B\n@enduml",
			want:   []string{"plantuml", "sequence"},
		},
		{
			name:   "@startuml with class → class",
			source: "@startuml\nclass Foo {}\nclass Bar {}\n@enduml",
			want:   []string{"class", "plantuml"},
		},
		{
			name:   "explicit @startactivity → activity",
			source: "@startactivity\n:do thing;\n@end",
			want:   []string{"activity", "plantuml"},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := HeuristicTags("plantuml", tc.source)
			sort.Strings(got)
			sort.Strings(tc.want)
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestHeuristicTags_OtherEngines(t *testing.T) {
	cases := []struct {
		engine string
		source string
		want   []string
	}{
		{"graphviz", "digraph G { A -> B }", []string{"directed", "graphviz"}},
		{"graphviz", "graph G { A -- B }", []string{"graphviz", "undirected"}}, // 不含 'digraph' → 走 'graph' 分支
		{"d2", "a -> b", []string{"d2", "flow"}},
		{"markmap", "# Root\n## Branch\n- leaf", []string{"markmap", "mindmap"}},
		{"excalidraw", "{}", []string{"excalidraw", "freehand"}},
		{"drawio", "<mxfile></mxfile>", []string{"drawio", "structured"}},
	}
	for _, tc := range cases {
		t.Run(tc.engine+"/"+tc.want[0], func(t *testing.T) {
			got := HeuristicTags(tc.engine, tc.source)
			sort.Strings(got)
			sort.Strings(tc.want)
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestHeuristicTags_Dedup(t *testing.T) {
	// engine name itself is added once; chart type detection adding the same
	// tag must not produce duplicates.
	got := HeuristicTags("mermaid", "flowchart TD\n  A --> B")
	seen := map[string]int{}
	for _, t := range got {
		seen[t]++
	}
	for tag, n := range seen {
		if n != 1 {
			t.Errorf("tag %q appears %d times, want 1", tag, n)
		}
	}
}
