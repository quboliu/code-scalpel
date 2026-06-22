package golang

import (
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestRelativizeNodeFilePaths(t *testing.T) {
	root := "/tmp/job-abc/source"
	ir := &irv1.AnalysisResult{Nodes: []*irv1.Node{
		{Id: "a", Location: &irv1.Location{FilePath: "/tmp/job-abc/source/pkg/analyzer/golang/ir_converter.go"}},
		{Id: "b", Location: &irv1.Location{FilePath: "proto/ir/v1/x.go"}},          // 已相对，不动
		{Id: "c", Location: &irv1.Location{FilePath: "/home/u/go/pkg/mod/dep/x.go"}}, // 源根外，保持
		{Id: "d", Location: nil},                                                     // 无 location
		{Id: "e", Location: &irv1.Location{FilePath: ""}},                            // 空
	}}
	relativizeNodeFilePaths(ir, root)
	want := map[string]string{
		"a": "pkg/analyzer/golang/ir_converter.go",
		"b": "proto/ir/v1/x.go",
		"c": "/home/u/go/pkg/mod/dep/x.go",
		"e": "",
	}
	for _, n := range ir.Nodes {
		if n.Location == nil {
			continue
		}
		if got := n.Location.FilePath; got != want[n.Id] {
			t.Errorf("node %s FilePath = %q, want %q", n.Id, got, want[n.Id])
		}
	}
}

func TestRelativizePosition(t *testing.T) {
	root := "/tmp/job-abc/source"
	cases := []struct{ in, want string }{
		{"/tmp/job-abc/source/pkg/queue/listener.go:175:13", "pkg/queue/listener.go:175:13"}, // file:line:col
		{"/tmp/job-abc/source/cmd/worker/main.go:42", "cmd/worker/main.go:42"},                // file:line
		{"/tmp/job-abc/source/cmd/worker/main.go", "cmd/worker/main.go"},                      // 仅 file
		{"pkg/x/y.go:10:5", "pkg/x/y.go:10:5"},                                                // 已相对，不动
		{"/home/u/go/pkg/mod/dep/x.go:5:3", "/home/u/go/pkg/mod/dep/x.go:5:3"},                // 源根外，保持
		{"", ""},                                                                              // 空
	}
	for _, c := range cases {
		if got := relativizePosition(c.in, root); got != c.want {
			t.Errorf("relativizePosition(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

func TestRelativizeEdgePositions(t *testing.T) {
	root := "/tmp/job-abc/source"
	ir := &irv1.AnalysisResult{Edges: []*irv1.Edge{
		{SourceId: "a", TargetId: "b", Type: irv1.EdgeType_EDGE_TYPE_CALLS,
			Properties: map[string]string{"position": "/tmp/job-abc/source/pkg/queue/listener.go:175:13"}},
		{SourceId: "c", TargetId: "d", Type: irv1.EdgeType_EDGE_TYPE_CALLS,
			Properties: map[string]string{"position": ""}},     // 空，不动
		{SourceId: "e", TargetId: "f", Type: irv1.EdgeType_EDGE_TYPE_CALLS, Properties: nil}, // 无 props
		{SourceId: "g", TargetId: "h", Type: irv1.EdgeType_EDGE_TYPE_REFERENCES,
			Properties: map[string]string{"other": "keep"}},    // 无 position 键
	}}
	relativizeEdgePositions(ir, root)
	if got := ir.Edges[0].Properties["position"]; got != "pkg/queue/listener.go:175:13" {
		t.Errorf("edge[0] position = %q, want relativized", got)
	}
	if got := ir.Edges[1].Properties["position"]; got != "" {
		t.Errorf("edge[1] position = %q, want empty unchanged", got)
	}
	if got := ir.Edges[3].Properties["other"]; got != "keep" {
		t.Errorf("edge[3] other prop = %q, want untouched", got)
	}
}
