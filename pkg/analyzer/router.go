package analyzer

// EngineFlags controls alternate analyzer routing.
type EngineFlags struct {
	JavaEngine     bool
	JavaEngineSoot bool
	RustEngine     bool
	JoernEngine    bool
}

// Resolve picks the right analyzer for a project, honoring engine flags.
func Resolve(registry *Registry, projectLang string, flags EngineFlags) Analyzer {
	if registry == nil {
		return nil
	}
	if flags.JoernEngine {
		if key, ok := joernKeyForLanguage(projectLang); ok {
			if a, err := registry.Get(key); err == nil {
				return a
			}
		}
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
	a, err := registry.Get(projectLang)
	if err != nil {
		return nil
	}
	return a
}

func joernKeyForLanguage(projectLang string) (string, bool) {
	switch projectLang {
	case LanguageRust:
		return "joern-rust", true
	case LanguageC:
		return "joern-c", true
	case LanguageCpp:
		return "joern-cpp", true
	case LanguagePython:
		return "joern-python", true
	default:
		return "", false
	}
}
