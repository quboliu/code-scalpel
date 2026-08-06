package typescript

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/timestamppb"
)

func TestAnalyzeParsesProtoFromSubprocess(t *testing.T) {
	dir := t.TempDir()
	protoPath := filepath.Join(dir, "result.pb")
	argsPath := filepath.Join(dir, "args.txt")
	scriptPath := filepath.Join(dir, "mock-node")

	want := &irv1.AnalysisResult{
		Language:        "typescript",
		AnalyzerVersion: "mock-tsc",
		AnalyzedAt:      timestamppb.Now(),
		Nodes: []*irv1.Node{{
			Id:            "function:foo",
			Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
			Name:          "foo",
			QualifiedName: "fixture.foo",
		}},
		Edges: []*irv1.Edge{{
			SourceId: "function:foo",
			TargetId: "function:bar",
			Type:     irv1.EdgeType_EDGE_TYPE_CALLS,
		}},
		Metrics: &irv1.AnalysisMetrics{TotalNodes: 1, TotalEdges: 1},
	}
	payload, err := proto.Marshal(want)
	if err != nil {
		t.Fatalf("marshal fixture proto: %v", err)
	}
	if err := os.WriteFile(protoPath, payload, 0o600); err != nil {
		t.Fatalf("write proto fixture: %v", err)
	}
	script := "#!/bin/sh\nprintf '%s\\n' \"$@\" > \"$TSC_TEST_ARGS\"\necho 'mock tsc log' >&2\ncat \"$TSC_TEST_PROTO\"\n"
	if err := os.WriteFile(scriptPath, []byte(script), 0o700); err != nil {
		t.Fatalf("write mock subprocess: %v", err)
	}

	t.Setenv("TSC_TEST_PROTO", protoPath)
	t.Setenv("TSC_TEST_ARGS", argsPath)

	sourceDir := filepath.Join(dir, "source")
	if err := os.Mkdir(sourceDir, 0o755); err != nil {
		t.Fatalf("mkdir source: %v", err)
	}

	got, err := New(TypeScriptConfig{
		NodeCmd:    scriptPath,
		ScriptPath: "/tmp/worker-ts/index.js",
		Timeout:    5 * time.Second,
	}).Analyze(t.Context(), sourceDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if got.GetLanguage() != "typescript" {
		t.Fatalf("Language = %q, want typescript", got.GetLanguage())
	}
	if got.GetAnalyzerVersion() != "mock-tsc" {
		t.Fatalf("AnalyzerVersion = %q, want mock-tsc", got.GetAnalyzerVersion())
	}
	if len(got.GetNodes()) != 1 || got.GetNodes()[0].GetId() != "function:foo" {
		t.Fatalf("Nodes = %#v", got.GetNodes())
	}
	if len(got.GetEdges()) != 1 || got.GetEdges()[0].GetType() != irv1.EdgeType_EDGE_TYPE_CALLS {
		t.Fatalf("Edges = %#v", got.GetEdges())
	}

	argsBytes, err := os.ReadFile(argsPath)
	if err != nil {
		t.Fatalf("read args: %v", err)
	}
	args := string(argsBytes)
	for _, wantArg := range []string{"/tmp/worker-ts/index.js", "--source", sourceDir, "--emit", "proto"} {
		if !strings.Contains(args, wantArg) {
			t.Fatalf("subprocess args %q missing %q", args, wantArg)
		}
	}
}

func TestAnalyzeRejectsNonProtoStdout(t *testing.T) {
	dir := t.TempDir()
	scriptPath := filepath.Join(dir, "mock-node")
	if err := os.WriteFile(scriptPath, []byte("#!/bin/sh\nprintf 'not proto'\n"), 0o700); err != nil {
		t.Fatalf("write mock subprocess: %v", err)
	}

	_, err := New(TypeScriptConfig{
		NodeCmd: scriptPath,
		Timeout: 5 * time.Second,
	}).Analyze(t.Context(), dir)
	if err == nil {
		t.Fatal("Analyze() error = nil, want unmarshal error")
	}
	if !strings.Contains(err.Error(), "unmarshal typescript-tsc proto stdout") {
		t.Fatalf("Analyze() error = %q", err)
	}
}
