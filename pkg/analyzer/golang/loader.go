// Package golang provides Go source code analysis capabilities.
// It uses go/packages, go/ssa, and go/callgraph to build call graphs
// and extract type information from Go source code.
package golang

import (
	"context"
	"fmt"
	"os"

	"golang.org/x/tools/go/packages"
)

// LoadConfig configures the package loading behavior
type LoadConfig struct {
	Context context.Context
	Dir     string
	Pattern string
	Patterns []string
	Tests   bool
	Env     []string
}

// LoadPackages loads Go packages from the specified directory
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

	// Create packages.Config
	pkgConfig := &packages.Config{
		Mode:    mode,
		Dir:     cfg.Dir,
		Tests:   cfg.Tests,
		Context: cfg.Context,
		Env:     append(os.Environ(), cfg.Env...),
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

	// Check for errors in loaded packages
	hasErrors := false
	for _, pkg := range pkgs {
		if len(pkg.Errors) > 0 {
			hasErrors = true
			for _, e := range pkg.Errors {
				fmt.Printf("Package error in %s: %v\n", pkg.PkgPath, e)
			}
		}
	}

	if hasErrors {
		return nil, fmt.Errorf("packages have errors, see messages above")
	}

	return pkgs, nil
}
