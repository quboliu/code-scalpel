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
