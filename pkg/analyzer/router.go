package analyzer

// EngineFlags controls alternate analyzer routing.
type EngineFlags struct {
	JavaEngine       bool
	JavaEngineSoot   bool
	RustEngine       bool
	TypescriptEngine bool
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
