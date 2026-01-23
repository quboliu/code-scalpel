package analyzer

import (
	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"
	"golang.org/x/tools/go/ssa/ssautil"
)

// SSABuildConfig configures SSA construction
type SSABuildConfig struct {
	Mode ssa.BuilderMode
}

// BuildSSA constructs SSA representation from loaded packages
func BuildSSA(pkgs []*packages.Package, cfg SSABuildConfig) (*ssa.Program, error) {
	// Create SSA program
	prog, _ := ssautil.AllPackages(pkgs, cfg.Mode)

	// Build SSA for all packages
	prog.Build()

	return prog, nil
}

// DefaultSSAConfig returns a default SSA build configuration
func DefaultSSAConfig() SSABuildConfig {
	return SSABuildConfig{
		Mode: ssa.InstantiateGenerics,
	}
}
