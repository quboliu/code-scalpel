// Package golang provides Go source code analysis capabilities.
// It uses go/packages, go/ssa, and go/callgraph to build call graphs
// and extract type information from Go source code.
package golang

import (
	"context"
	"fmt"
	"log/slog"
	"os"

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
//   - Sets GOFLAGS=-mod=mod to allow go.sum modifications if needed.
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
	// - GOFLAGS=-mod=mod allows modifying go.sum if necessary
	// - GOWORK=off disables workspace mode（与 -mod=mod 冲突会导致
	//   "go: -mod may only be set to readonly or vendor when in workspace mode" 错误，
	//   实测 prometheus 等带 go.work 的项目分析失败）。
	env := append(os.Environ(), cfg.Env...)
	env = appendEnvIfMissing(env, "GOTOOLCHAIN", "local")
	env = appendEnvIfMissing(env, "GOFLAGS", "-mod=mod")
	env = appendEnvIfMissing(env, "GOWORK", "off")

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

// appendEnvIfMissing appends key=value to env only if key is not already set.
func appendEnvIfMissing(env []string, key, value string) []string {
	prefix := key + "="
	for _, e := range env {
		if len(e) >= len(prefix) && e[:len(prefix)] == prefix {
			return env // already set
		}
	}
	return append(env, prefix+value)
}
