package analyzer

// EngineFlags controls alternate analyzer routing.
type EngineFlags struct {
	JavaEngine       bool
	JavaEngineSoot   bool
	RustEngine       bool
	TypescriptEngine bool
	// JoernEngine 启用 Joern v4 + Step 4 cpg-to-ir.sc 走 rust/c/cpp/python。
	// 优先级最高，会先于 RustEngine (rust-analyzer LSP) 路由。
	JoernEngine bool
}

// Resolve picks the right analyzer for a project, honoring engine flags.
func Resolve(registry *Registry, projectLang string, flags EngineFlags) Analyzer {
	if registry == nil {
		return nil
	}
	if projectLang == LanguageJava && flags.JavaEngineSoot {
		if a, err := registry.Get("java-sootup"); err == nil {
			return a
		}
	}
	if projectLang == LanguageJava && flags.JavaEngine {
		if a, err := registry.Get("java-jdt"); err == nil {
			return a
		}
	}
	if flags.JoernEngine {
		switch projectLang {
		case LanguageRust:
			if a, err := registry.Get("joern-rust"); err == nil {
				return a
			}
		case LanguageC:
			if a, err := registry.Get("joern-c"); err == nil {
				return a
			}
		case LanguageCpp:
			if a, err := registry.Get("joern-cpp"); err == nil {
				return a
			}
		case LanguagePython:
			if a, err := registry.Get("joern-python"); err == nil {
				return a
			}
		}
	}
	if projectLang == LanguageRust && flags.RustEngine {
		if a, err := registry.Get("rust-analyzer"); err == nil {
			return a
		}
	}
	if (projectLang == LanguageTypescript || projectLang == LanguageJavascript) && flags.TypescriptEngine {
		if a, err := registry.Get("typescript-tsc"); err == nil {
			return a
		}
	}
	a, err := registry.Get(projectLang)
	if err != nil {
		return nil
	}
	return a
}
