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

func TestFlowEdgeDisplayPosition(t *testing.T) {
	cases := []struct{ in, want string }{
		{"pkg/queue/listener.go:175:13", "pkg/queue/listener.go:175"}, // file:line:col → file:line
		{"cmd/worker/main.go:42", "cmd/worker/main.go:42"},            // file:line 原样
		{"cmd/worker/main.go", "cmd/worker/main.go"},                  // 仅 file 原样
		{"", ""},                                                      // 空安全
		{"  pkg/x.go:9:1  ", "pkg/x.go:9"},                            // trim + 丢列号
	}
	for _, c := range cases {
		if got := flowEdgeDisplayPosition(c.in); got != c.want {
			t.Errorf("flowEdgeDisplayPosition(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}
