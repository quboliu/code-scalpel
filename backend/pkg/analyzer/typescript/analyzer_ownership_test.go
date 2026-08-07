package typescript

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// TestPackageOwnershipMonorepo drives the real Node worker against a runtime-generated
// monorepo fixture and asserts the package-ownership contract that the zod
// production bug violated:
//
//   - files are grouped into per-directory packages (packages/alpha, packages/beta,
//     and the root package), not collapsed into a single package;
//   - the TypeScript compiler's own lib.*.d.ts and any node_modules file are excluded
//     from the project file set (no FILE node points into node_modules);
//   - every file is contained by the package matching its directory.
//
// The package-ownership logic lives in the Node worker (deployments/docker/worker-ts),
// so this is an end-to-end test through the subprocess. It is fail-closed: when the
// built worker / node toolchain is unavailable it skips with a precise reason, unless
// CS_TS_WORKER_E2E=1 forces it, in which case a missing worker is a hard failure.
func TestPackageOwnershipMonorepo(t *testing.T) {
	forced := os.Getenv("CS_TS_WORKER_E2E") == "1"

	repoRoot := repoRootForTest(t)
	workerIndex := envOr("CS_TS_WORKER_INDEX", filepath.Join(repoRoot, "deployments", "docker", "worker-ts", "dist", "index.js"))
	workerDir := filepath.Dir(filepath.Dir(workerIndex)) // .../worker-ts
	protoPath := filepath.Join(repoRoot, "proto", "ir", "v1", "analysis.proto")
	fixture := syntheticMonorepoFixture(t)

	nodeCmd := envOr("CS_TS_WORKER_NODE", "node")
	if reason := workerUnavailable(nodeCmd, workerIndex, workerDir, protoPath, fixture); reason != "" {
		msg := "typescript worker not runnable: " + reason +
			" (build it with `npm ci && npm run build` in deployments/docker/worker-ts; set CS_TS_WORKER_E2E=1 to make this a hard failure)"
		if forced {
			t.Fatal(msg)
		}
		t.Skip(msg)
	}

	// The compiled worker resolves analysis.proto relative to its own dist dir, which
	// only exists in the Docker image; point it at the repo proto explicitly.
	t.Setenv("TS_WORKER_PROTO", protoPath)

	result, err := New(TypeScriptConfig{
		NodeCmd:    nodeCmd,
		ScriptPath: workerIndex,
		Timeout:    2 * time.Minute,
	}).Analyze(t.Context(), fixture)
	if err != nil {
		t.Fatalf("Analyze(monorepo) error = %v", err)
	}

	packages := make([]*irv1.Node, 0)
	files := make([]*irv1.Node, 0)
	nodeByID := make(map[string]*irv1.Node, len(result.GetNodes()))
	for _, n := range result.GetNodes() {
		nodeByID[n.GetId()] = n
		switch n.GetType() {
		case irv1.NodeType_NODE_TYPE_PACKAGE:
			packages = append(packages, n)
		case irv1.NodeType_NODE_TYPE_FILE:
			files = append(files, n)
		}
	}

	// 1) Per-directory packages: alpha, beta, root — at least three.
	pkgQNames := make(map[string]bool, len(packages))
	for _, p := range packages {
		pkgQNames[p.GetQualifiedName()] = true
	}
	if len(packages) < 3 {
		t.Fatalf("expected >=3 package nodes (per-directory), got %d: %v", len(packages), keys(pkgQNames))
	}
	for _, want := range []string{"packages/alpha", "packages/beta", "monorepo"} {
		if !pkgQNames[want] {
			t.Fatalf("missing package node %q; got %v", want, keys(pkgQNames))
		}
	}

	// 2) No package or file leaks from node_modules / the compiler lib.
	for _, p := range packages {
		if looksExternalPath(p.GetQualifiedName()) || looksExternalPath(p.GetName()) {
			t.Fatalf("package node leaked into external dependency: %q", p.GetQualifiedName())
		}
	}
	for _, f := range files {
		fp := f.GetLocation().GetFilePath()
		if fp == "" {
			fp = f.GetQualifiedName()
		}
		if looksExternalPath(fp) {
			t.Fatalf("file node leaked from external dep / compiler lib: %q", fp)
		}
	}

	// 3) Every file is contained by the package matching its directory.
	ownerByFile := make(map[string]*irv1.Node)
	for _, e := range result.GetEdges() {
		if e.GetType() != irv1.EdgeType_EDGE_TYPE_CONTAINS {
			continue
		}
		if src := nodeByID[e.GetSourceId()]; src != nil && src.GetType() == irv1.NodeType_NODE_TYPE_PACKAGE {
			ownerByFile[e.GetTargetId()] = src
		}
	}
	wantOwner := map[string]string{
		"packages/alpha/index.ts": "packages/alpha",
		"packages/beta/index.ts":  "packages/beta",
		"index.ts":                "monorepo",
	}
	if len(files) != len(wantOwner) {
		t.Fatalf("expected exactly %d project file nodes, got %d: %v", len(wantOwner), len(files), fileNames(files))
	}
	for _, f := range files {
		rel := f.GetQualifiedName()
		want, ok := wantOwner[rel]
		if !ok {
			t.Fatalf("unexpected project file node: %q", rel)
		}
		owner := ownerByFile[f.GetId()]
		if owner == nil {
			t.Fatalf("file %q has no containing package", rel)
		}
		if owner.GetQualifiedName() != want {
			t.Fatalf("file %q contained by package %q, want %q", rel, owner.GetQualifiedName(), want)
		}
	}
}

func syntheticMonorepoFixture(t *testing.T) string {
	t.Helper()
	root := filepath.Join(t.TempDir(), "monorepo")
	files := map[string]string{
		"index.ts":                `export const rootVersion = "1.0.0";`,
		"packages/alpha/index.ts": `export const alpha = (value: number) => parseInt(String(value), 10) + 1;`,
		"packages/beta/index.ts":  `export const beta = (name: string) => { console.log(name); return name; };`,
	}
	for relativePath, content := range files {
		path := filepath.Join(root, filepath.FromSlash(relativePath))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("create synthetic fixture directory: %v", err)
		}
		if err := os.WriteFile(path, []byte(content+"\n"), 0o644); err != nil {
			t.Fatalf("write synthetic fixture: %v", err)
		}
	}
	return root
}

func repoRootForTest(t *testing.T) string {
	t.Helper()
	cwd, err := os.Getwd()
	if err != nil {
		t.Fatalf("getwd: %v", err)
	}
	// Test cwd is pkg/analyzer/typescript; repo root is three levels up.
	return filepath.Clean(filepath.Join(cwd, "..", "..", ".."))
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

// workerUnavailable returns a non-empty reason when the worker subprocess cannot run.
func workerUnavailable(nodeCmd, workerIndex, workerDir, protoPath, fixture string) string {
	if _, err := exec.LookPath(nodeCmd); err != nil {
		return "node not found in PATH (" + nodeCmd + ")"
	}
	for _, p := range []string{
		workerIndex,
		protoPath,
		fixture,
		filepath.Join(workerDir, "node_modules", "typescript"),
		filepath.Join(workerDir, "node_modules", "protobufjs"),
	} {
		if _, err := os.Stat(p); err != nil {
			return "missing " + p
		}
	}
	return ""
}

// looksExternalPath reports whether a path points into node_modules / the TS lib dir.
func looksExternalPath(s string) bool {
	return strings.Contains(s, "node_modules") || strings.Contains(s, "typescript/lib")
}

func keys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

func fileNames(files []*irv1.Node) []string {
	out := make([]string, 0, len(files))
	for _, f := range files {
		out = append(out, f.GetQualifiedName())
	}
	return out
}
