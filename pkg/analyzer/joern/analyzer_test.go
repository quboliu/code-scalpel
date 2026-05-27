package joern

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

func TestAnalyzeRunsFrontendAndConverter(t *testing.T) {
	dir := t.TempDir()
	frontendDir := filepath.Join(dir, "frontends")
	if err := os.Mkdir(frontendDir, 0o755); err != nil {
		t.Fatalf("mkdir frontend dir: %v", err)
	}

	argsPath := filepath.Join(dir, "args.txt")
	frontendScript := "#!/bin/sh\nprintf 'frontend:%s\\n' \"$*\" >> \"$JOERN_TEST_ARGS\"\nout=''\nprev=''\nfor arg in \"$@\"; do\n  if [ \"$prev\" = '--output' ]; then out=\"$arg\"; fi\n  prev=\"$arg\"\ndone\n[ -n \"$out\" ] || exit 11\nprintf 'mock cpg' > \"$out\"\n"
	if err := os.WriteFile(filepath.Join(frontendDir, "rust2cpg"), []byte(frontendScript), 0o700); err != nil {
		t.Fatalf("write frontend: %v", err)
	}

	want := &irv1.AnalysisResult{
		Language:        "rust",
		AnalyzerVersion: "mock-joern",
		AnalyzedAt:      timestamppb.Now(),
		Nodes: []*irv1.Node{{
			Id:            "function:demo::main",
			Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
			Name:          "main",
			QualifiedName: "demo::main",
		}},
		Edges: []*irv1.Edge{{
			SourceId: "file:src/main.rs",
			TargetId: "function:demo::main",
			Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
		}},
		Metrics: &irv1.AnalysisMetrics{TotalNodes: 1, TotalEdges: 1},
	}
	payload, err := proto.Marshal(want)
	if err != nil {
		t.Fatalf("marshal fixture proto: %v", err)
	}
	protoPath := filepath.Join(dir, "result.pb")
	if err := os.WriteFile(protoPath, payload, 0o600); err != nil {
		t.Fatalf("write proto fixture: %v", err)
	}

	joernPath := filepath.Join(dir, "joern")
	joernScript := "#!/bin/sh\nprintf 'joern:%s\\n' \"$*\" >> \"$JOERN_TEST_ARGS\"\nout=''\nfor arg in \"$@\"; do\n  case \"$arg\" in outPath=*) out=\"${arg#outPath=}\" ;; esac\ndone\n[ -n \"$out\" ] || exit 12\ncat \"$JOERN_TEST_PROTO\" > \"$out\"\n"
	if err := os.WriteFile(joernPath, []byte(joernScript), 0o700); err != nil {
		t.Fatalf("write joern: %v", err)
	}

	sourceDir := filepath.Join(dir, "source")
	if err := os.Mkdir(sourceDir, 0o755); err != nil {
		t.Fatalf("mkdir source: %v", err)
	}

	t.Setenv("JOERN_TEST_ARGS", argsPath)
	t.Setenv("JOERN_TEST_PROTO", protoPath)

	got, err := MustNew("rust", JoernConfig{
		JoernBin:    joernPath,
		ScriptPath:  "/tmp/cpg-to-ir.sc",
		FrontendDir: frontendDir,
		HeapMax:     "256m",
		Timeout:     5 * time.Second,
	}).Analyze(t.Context(), sourceDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if got.GetLanguage() != "rust" {
		t.Fatalf("Language = %q, want rust", got.GetLanguage())
	}
	if got.GetAnalyzerVersion() != "mock-joern" {
		t.Fatalf("AnalyzerVersion = %q, want mock-joern", got.GetAnalyzerVersion())
	}
	if len(got.GetNodes()) != 1 || got.GetNodes()[0].GetId() != "function:demo::main" {
		t.Fatalf("Nodes = %#v", got.GetNodes())
	}

	argsBytes, err := os.ReadFile(argsPath)
	if err != nil {
		t.Fatalf("read args: %v", err)
	}
	args := string(argsBytes)
	for _, wantArg := range []string{
		"frontend:" + sourceDir,
		"--output",
		"joern:--script /tmp/cpg-to-ir.sc",
		"cpgPath=",
		"outPath=",
		"language=rust",
	} {
		if !strings.Contains(args, wantArg) {
			t.Fatalf("subprocess args %q missing %q", args, wantArg)
		}
	}
}

func TestAnalyzeRejectsNonProtoOutput(t *testing.T) {
	dir := t.TempDir()
	frontendDir := filepath.Join(dir, "frontends")
	if err := os.Mkdir(frontendDir, 0o755); err != nil {
		t.Fatalf("mkdir frontend dir: %v", err)
	}
	frontendScript := "#!/bin/sh\nout=''\nprev=''\nfor arg in \"$@\"; do\n  if [ \"$prev\" = '--output' ]; then out=\"$arg\"; fi\n  prev=\"$arg\"\ndone\nprintf 'mock cpg' > \"$out\"\n"
	if err := os.WriteFile(filepath.Join(frontendDir, "pysrc2cpg"), []byte(frontendScript), 0o700); err != nil {
		t.Fatalf("write frontend: %v", err)
	}
	joernPath := filepath.Join(dir, "joern")
	joernScript := "#!/bin/sh\nout=''\nfor arg in \"$@\"; do\n  case \"$arg\" in outPath=*) out=\"${arg#outPath=}\" ;; esac\ndone\nprintf 'not proto' > \"$out\"\n"
	if err := os.WriteFile(joernPath, []byte(joernScript), 0o700); err != nil {
		t.Fatalf("write joern: %v", err)
	}

	_, err := MustNew("python", JoernConfig{
		JoernBin:    joernPath,
		FrontendDir: frontendDir,
		Timeout:     5 * time.Second,
	}).Analyze(t.Context(), dir)
	if err == nil {
		t.Fatal("Analyze() error = nil, want unmarshal error")
	}
	if !strings.Contains(err.Error(), "unmarshal joern IR proto") {
		t.Fatalf("Analyze() error = %q", err)
	}
}
