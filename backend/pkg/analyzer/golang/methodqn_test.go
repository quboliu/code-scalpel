package golang

import "testing"

func TestMethodQualifiedName(t *testing.T) {
	cases := []struct{ pkg, recv, name, want string }{
		{"github.com/acme/app/pkg/analyzer/javajdt", "JdtAnalyzer", "Analyze", "github.com/acme/app/pkg/analyzer/javajdt.(JdtAnalyzer).Analyze"},
		{"proto/ir/v1", "AnalysisMetrics", "Reset", "proto/ir/v1.(AnalysisMetrics).Reset"},
		{"", "Orphan", "M", "(Orphan).M"}, // 包未知时退回旧形态
	}
	for _, c := range cases {
		if got := methodQualifiedName(c.pkg, c.recv, c.name); got != c.want {
			t.Errorf("methodQualifiedName(%q,%q,%q)=%q want %q", c.pkg, c.recv, c.name, got, c.want)
		}
	}
}
