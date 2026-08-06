package analyzer

import (
	"fmt"
	"sync"
)

// Registry manages available analyzers by language.
type Registry struct {
	mu        sync.RWMutex
	analyzers map[string]Analyzer
}

// NewRegistry creates a new analyzer registry.
func NewRegistry() *Registry {
	return &Registry{
		analyzers: make(map[string]Analyzer),
	}
}

// Register adds an analyzer to the registry.
func (r *Registry) Register(a Analyzer) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.analyzers[a.Language()] = a
}

// Get retrieves an analyzer by language.
func (r *Registry) Get(language string) (Analyzer, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	a, ok := r.analyzers[language]
	if !ok {
		return nil, ErrUnsupportedLanguage{Language: language}
	}
	return a, nil
}

// Languages returns all registered language identifiers.
func (r *Registry) Languages() []string {
	r.mu.RLock()
	defer r.mu.RUnlock()

	langs := make([]string, 0, len(r.analyzers))
	for lang := range r.analyzers {
		langs = append(langs, lang)
	}
	return langs
}

// MustGet retrieves an analyzer or panics if not found.
func (r *Registry) MustGet(language string) Analyzer {
	a, err := r.Get(language)
	if err != nil {
		panic(fmt.Sprintf("analyzer not found: %s", language))
	}
	return a
}

// DefaultRegistry is the global analyzer registry.
var DefaultRegistry = NewRegistry()

// Register adds an analyzer to the default registry.
func Register(a Analyzer) {
	DefaultRegistry.Register(a)
}

// Get retrieves an analyzer from the default registry.
func Get(language string) (Analyzer, error) {
	return DefaultRegistry.Get(language)
}
