package joern

import (
	"os"
	"path/filepath"
	"regexp"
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

// TestFrontendCommandSourceScoping verifies the audit-A3 --exclude-regex wiring:
// the input dir stays positional-first, the default config forwards the exclude
// flag, and an explicitly empty ExcludeRegex omits the flag entirely.
func TestFrontendCommandSourceScoping(t *testing.T) {
	// MustNew runs withDefaults, so an unset ExcludeRegex becomes the default.
	a := MustNew("rust", JoernConfig{FrontendDir: "/fe"})
	bin, args, err := a.frontendCommand("/src/proj", "/tmp/cpg.bin")
	if err != nil {
		t.Fatalf("frontendCommand() error = %v", err)
	}
	if !strings.HasSuffix(bin, "/fe/rust2cpg") {
		t.Fatalf("frontend bin = %q, want .../fe/rust2cpg", bin)
	}
	if len(args) == 0 || args[0] != "/src/proj" {
		t.Fatalf("input dir must be the first positional arg, got %v", args)
	}
	idx := indexOf(args, "--exclude-regex")
	if idx < 0 {
		t.Fatalf("default config must forward --exclude-regex, got %v", args)
	}
	if idx+1 >= len(args) || args[idx+1] != DefaultExcludeRegex {
		t.Fatalf("--exclude-regex value = %v, want DefaultExcludeRegex", args)
	}

	// Construct the analyzer directly to bypass withDefaults and assert that an
	// explicitly empty ExcludeRegex disables the flag.
	bare := &JoernAnalyzer{language: "c", key: KeyC, cfg: JoernConfig{FrontendDir: "/fe"}}
	_, bareArgs, err := bare.frontendCommand("/src/proj", "/tmp/cpg.bin")
	if err != nil {
		t.Fatalf("frontendCommand() (empty exclude) error = %v", err)
	}
	if indexOf(bareArgs, "--exclude-regex") >= 0 {
		t.Fatalf("empty ExcludeRegex must omit the flag, got %v", bareArgs)
	}
}

// TestDefaultExcludeRegexSemantics validates the source-scoping pattern against
// real Joern-style relative paths. Joern matches via Java String.matches (full
// match), emulated here with ^...$ in Go's RE2. Dependency / docs / tests dirs
// are excluded; real library source is kept, including the "depsolver.c" /
// "leveldb/db" cases that must not partial-match the "deps"/"db" segments.
func TestDefaultExcludeRegexSemantics(t *testing.T) {
	re := regexp.MustCompile("^(?:" + DefaultExcludeRegex + ")$")

	excluded := []string{
		"redis-7.4.9/deps/fpconv/fpconv_dtoa.c",
		"fastapi-0.115.14/docs_src/additional/tutorial001.py",
		"fastapi-0.115.14/tests/test_routing.py",
		"node_modules/foo/index.js",
		"target/debug/build/gen.rs",
		"a/b/vendor/lib.c",
		"proj/third_party/zlib/zlib.c",
		".git/config",
		"benches/throughput.rs",
	}
	kept := []string{
		"redis-7.4.9/src/server.c",
		"fastapi/routing.py",
		"mysrc/depsolver.c", // must NOT match the "deps" segment
		"leveldb/db/version_set.cc",
		"src/main.rs",
		"tokio/src/runtime/mod.rs",
	}
	for _, p := range excluded {
		if !re.MatchString(p) {
			t.Errorf("expected EXCLUDE %q, but it was kept", p)
		}
	}
	for _, p := range kept {
		if re.MatchString(p) {
			t.Errorf("expected KEEP %q, but it was excluded", p)
		}
	}
}

func indexOf(xs []string, target string) int {
	for i, x := range xs {
		if x == target {
			return i
		}
	}
	return -1
}
