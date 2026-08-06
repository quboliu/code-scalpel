// Package bootstrap builds the analyzer registry used by worker and analyze-runner.
package bootstrap

import (
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/javasoot"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/joern"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/polyglot"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/rustanalyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/treesitter"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/typescript"
)

// BuildRegistry returns the single analyzer registration source shared by the
// in-process worker path and the out-of-process analyze-runner.
func BuildRegistry(flags analyzer.EngineFlags, logger *slog.Logger) *analyzer.Registry {
	registry := analyzer.NewRegistry()

	registry.Register(golang.NewSSAAnalyzer())
	registry.Register(treesitter.NewJavaAnalyzer())
	registry.Register(treesitter.NewRustAnalyzer())
	registry.Register(treesitter.NewCAnalyzer())
	registry.Register(treesitter.NewCppAnalyzer())
	registry.Register(treesitter.NewPythonAnalyzer())

	registry.Register(javajdt.New(javajdt.DefaultConfig()))
	registry.Register(javasoot.New(javasoot.DefaultConfig()))
	registry.Register(rustanalyzer.New(rustanalyzer.DefaultConfig()))
	registry.Register(typescript.New(typescript.DefaultConfig()))

	for _, joernLang := range []string{analyzer.LanguageRust, analyzer.LanguageC, analyzer.LanguageCpp, analyzer.LanguagePython} {
		ja, err := joern.New(joernLang, joern.DefaultConfig())
		if err != nil {
			if logger != nil {
				logger.Warn("joern analyzer register failed", "language", joernLang, "error", err)
			}
			continue
		}
		registry.Register(ja)
	}

	registry.Register(polyglot.New(polyglot.Config{
		Registry: registry,
		Flags:    flags,
	}))
	return registry
}
