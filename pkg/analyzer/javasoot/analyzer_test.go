package javasoot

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
	scriptPath := filepath.Join(dir, "mock-java")

	want := &irv1.AnalysisResult{
		Language:        "java",
		AnalyzerVersion: "mock-sootup",
		AnalyzedAt:      timestamppb.Now(),
		Nodes: []*irv1.Node{{
			Id:            "class:pocfixtures.Foo",
			Type:          irv1.NodeType_NODE_TYPE_CLASS,
			Name:          "Foo",
			QualifiedName: "pocfixtures.Foo",
		}},
		Edges: []*irv1.Edge{{
			SourceId: "package:pocfixtures",
			TargetId: "class:pocfixtures.Foo",
			Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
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
	script := "#!/bin/sh\nprintf '%s\\n' \"$@\" > \"$SOOTUP_TEST_ARGS\"\necho 'mock sootup log' >&2\ncat \"$SOOTUP_TEST_PROTO\"\n"
	if err := os.WriteFile(scriptPath, []byte(script), 0o700); err != nil {
		t.Fatalf("write mock subprocess: %v", err)
	}

	t.Setenv("SOOTUP_TEST_PROTO", protoPath)
	t.Setenv("SOOTUP_TEST_ARGS", argsPath)

	sourceDir := filepath.Join(dir, "source")
	if err := os.Mkdir(sourceDir, 0o755); err != nil {
		t.Fatalf("mkdir source: %v", err)
	}

	got, err := New(SootUpConfig{
		JavaCmd: scriptPath,
		JarPath: "/tmp/sootup-worker.jar",
		HeapMax: "256m",
		Timeout: 5 * time.Second,
	}).Analyze(t.Context(), sourceDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if got.GetLanguage() != "java" {
		t.Fatalf("Language = %q, want java", got.GetLanguage())
	}
	if got.GetAnalyzerVersion() != "mock-sootup" {
		t.Fatalf("AnalyzerVersion = %q, want mock-sootup", got.GetAnalyzerVersion())
	}
	if len(got.GetNodes()) != 1 || got.GetNodes()[0].GetId() != "class:pocfixtures.Foo" {
		t.Fatalf("Nodes = %#v", got.GetNodes())
	}
	if len(got.GetEdges()) != 1 || got.GetEdges()[0].GetType() != irv1.EdgeType_EDGE_TYPE_CONTAINS {
		t.Fatalf("Edges = %#v", got.GetEdges())
	}

	argsBytes, err := os.ReadFile(argsPath)
	if err != nil {
		t.Fatalf("read args: %v", err)
	}
	args := string(argsBytes)
	for _, wantArg := range []string{"-Xmx256m", "-jar", "/tmp/sootup-worker.jar", "--source", sourceDir, "--emit", "proto"} {
		if !strings.Contains(args, wantArg) {
			t.Fatalf("subprocess args %q missing %q", args, wantArg)
		}
	}
}

func TestAnalyzeRejectsNonProtoStdout(t *testing.T) {
	dir := t.TempDir()
	scriptPath := filepath.Join(dir, "mock-java")
	if err := os.WriteFile(scriptPath, []byte("#!/bin/sh\nprintf 'not proto'\n"), 0o700); err != nil {
		t.Fatalf("write mock subprocess: %v", err)
	}

	_, err := New(SootUpConfig{
		JavaCmd: scriptPath,
		JarPath: "/tmp/sootup-worker.jar",
		Timeout: 5 * time.Second,
	}).Analyze(t.Context(), dir)
	if err == nil {
		t.Fatal("Analyze() error = nil, want unmarshal error")
	}
	if !strings.Contains(err.Error(), "unmarshal java-sootup proto stdout") {
		t.Fatalf("Analyze() error = %q", err)
	}
}
