// Package golang provides Go source code analysis capabilities.
// It uses go/packages, go/ssa, and go/callgraph to build call graphs
// and extract type information from Go source code.
package golang

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"golang.org/x/tools/go/packages"
)

// LoadConfig configures the package loading behavior
type LoadConfig struct {
	Context  context.Context
	Dir      string
	Pattern  string
	Patterns []string
	Tests    bool
	Env      []string
}

// LoadPackages loads Go packages from the specified directory.
//
// Key behaviors:
//   - Sets GOTOOLCHAIN=local to prevent automatic toolchain downloads when
//     the project's go.mod declares a newer Go version than what's installed.
//     This ensures analysis works even on Go master branch or future versions.
//   - Runs package loading offline: no module proxy, checksum DB, direct VCS
//     fetches, or go.sum rewrites. Missing external dependencies should fail
//     fast instead of turning repository analysis into a network operation.
//   - Tolerates per-package errors (e.g. cgo, assembly, missing tools) and
//     returns all successfully loaded packages. Only returns an error if
//     zero packages could be loaded.
func LoadPackages(cfg LoadConfig) ([]*packages.Package, error) {
	// Configure the package loading mode
	mode := packages.NeedName |
		packages.NeedFiles |
		packages.NeedCompiledGoFiles |
		packages.NeedImports |
		packages.NeedDeps |
		packages.NeedTypes |
		packages.NeedSyntax |
		packages.NeedTypesInfo

	// Build environment:
	// - GOTOOLCHAIN=local prevents downloading unavailable toolchains
	//   (e.g. when analyzing Go master branch with go 1.27 on Go 1.26)
	// - GOFLAGS uses local vendor/ when present, otherwise -mod=readonly to
	//   prevent extracted uploads from being mutated.
	// - GOPROXY/GOSUMDB/GOVCS disable module network access. In polyglot
	//   analysis, callers can fall back to TreeSitter when precise SSA loading
	//   is impossible with local module state.
	// - GOWORK=off disables workspace mode so package loading observes the
	//   selected module root instead of an enclosing workspace from the archive.
	env := offlineGoEnv(cfg.Dir, cfg.Env)

	pkgConfig := &packages.Config{
		Mode:    mode,
		Dir:     cfg.Dir,
		Tests:   cfg.Tests,
		Context: cfg.Context,
		Env:     env,
	}

	// Load packages
	patterns := cfg.Patterns
	if len(patterns) == 0 {
		patterns = []string{cfg.Pattern}
	}
	pkgs, err := packages.Load(pkgConfig, patterns...)
	if err != nil {
		return nil, fmt.Errorf("failed to load packages: %w", err)
	}

	// Filter out packages with errors, but don't fail entirely.
	// Some packages (especially in the Go stdlib) may have errors due to
	// cgo, assembly files, or missing build tools, while the majority
	// of packages load successfully.
	var valid []*packages.Package
	errorCount := 0
	for _, pkg := range pkgs {
		if len(pkg.Errors) > 0 {
			errorCount++
			for _, e := range pkg.Errors {
				slog.Debug("package load error (skipped)",
					"package", pkg.PkgPath,
					"error", e)
			}
			continue
		}
		valid = append(valid, pkg)
	}

	if errorCount > 0 {
		slog.Warn("some packages had errors and were skipped",
			"total", len(pkgs),
			"errors", errorCount,
			"loaded", len(valid))
	}

	if len(valid) == 0 {
		if errorCount > 0 {
			return nil, fmt.Errorf("all %d packages had errors, none could be loaded", errorCount)
		}
		return nil, fmt.Errorf("no packages found")
	}

	return valid, nil
}

func offlineGoEnv(dir string, extra []string) []string {
	env := mergeEnv(os.Environ(), extra)
	env = setEnv(env, "GOTOOLCHAIN", "local")
	env = setEnv(env, "GOFLAGS", offlineGoFlags(dir))
	env = setEnv(env, "GOWORK", "off")
	env = setEnv(env, "GOPROXY", "off")
	env = setEnv(env, "GOSUMDB", "off")
	env = setEnv(env, "GOVCS", "*:off")
	return env
}

func mergeEnv(base, extra []string) []string {
	env := append([]string(nil), base...)
	for _, entry := range extra {
		key, value, ok := strings.Cut(entry, "=")
		if !ok || key == "" {
			env = append(env, entry)
			continue
		}
		env = setEnv(env, key, value)
	}
	return env
}

func setEnv(env []string, key, value string) []string {
	prefix := key + "="
	next := env[:0]
	for _, e := range env {
		if len(e) >= len(prefix) && e[:len(prefix)] == prefix {
			continue
		}
		next = append(next, e)
	}
	return append(next, prefix+value)
}

func offlineGoFlags(dir string) string {
	if _, err := os.Stat(filepath.Join(dir, "vendor", "modules.txt")); err == nil {
		return "-mod=vendor"
	}
	return "-mod=readonly"
}

// FreeNonRootSyntax 释放非 root 包（transitive deps）的 AST 与 TypesInfo 内存。
//
// 背景（ADR-0004 v1.1.x / forum-verdict.md C3）：go/packages 的 NeedDeps + NeedSyntax +
// NeedTypesInfo mode flags 是全局作用的——root 与所有 transitive deps 都被完整 parse
// + type-check 进内存。对 prometheus（go.sum 828 行 ≈ 414 module，含 AWS/Azure/k8s/
// Docker 全套云 SDK），单次 Load 峰值 VmRSS 实测 17.8 GB（19.5 GB 容器边缘）。
//
// 设计：Load 完成、得到完整 types.Package 头信息后，**立即**把非 root 的 Syntax 与
// TypesInfo 置 nil 并 runtime.GC()。`types.Package`（导出符号、签名、interface
// method set）保留，SSA 仍能正确解析 imports 类型；但 deps 的 AST + per-file
// TypesInfo 不再驻留，预估峰值降到 4-6 GB。
//
// 副作用：deps 的 SSA function body 不会被构建（ssautil.AllPackages 看不到 Syntax
// 就跳过构建）。这正是我们要的：CHA callgraph 只需 types interface set，不需要
// dep 函数体。RTA/VTA 算法会损失 ~5% indirect call 精度——默认 CHA 不受影响。
//
// 返回被释放 syntax 的非 root 包计数（用于日志）。
func FreeNonRootSyntax(roots []*packages.Package) int {
	rootIDs := make(map[string]bool, len(roots))
	for _, p := range roots {
		if p != nil {
			rootIDs[p.ID] = true
		}
	}

	freed := 0
	visited := make(map[string]bool)
	var walk func(p *packages.Package)
	walk = func(p *packages.Package) {
		if p == nil || visited[p.ID] {
			return
		}
		visited[p.ID] = true
		if !rootIDs[p.ID] {
			if p.Syntax != nil {
				p.Syntax = nil
				freed++
			}
			if p.TypesInfo != nil {
				p.TypesInfo = nil
			}
		}
		for _, imp := range p.Imports {
			walk(imp)
		}
	}
	for _, p := range roots {
		walk(p)
	}
	if freed > 0 {
		runtime.GC()
	}
	return freed
}
