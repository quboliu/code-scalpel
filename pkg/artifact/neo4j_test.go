package artifact

import "testing"

func TestNormalizeGraphPackagePath_RejectsReceiverFragments(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		// Go 无包限定方法回退产物 —— 应剔为空（非真实包）。
		{"(AnalysisMetrics)", ""},
		{"(messageState)", ""},
		{"(*RustAnalyzer)", ""},
		{"pkg.(Receiver)", ""}, // 含括号即剔
		// 真实包路径（无 marker）—— 原样保留。
		{"github.com/acme/proto/ir/v1", "github.com/acme/proto/ir/v1"},
		{"sync", "sync"},
		{"", ""},
		// /pkg/ 等 marker 截断行为不变（既有逻辑）。
		{"github.com/acme/app/pkg/graph/neo4j", "pkg/graph/neo4j"},
	}
	for _, c := range cases {
		if got := normalizeGraphPackagePath(c.in); got != c.want {
			t.Errorf("normalizeGraphPackagePath(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}
