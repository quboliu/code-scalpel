package analyzer

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// FidelityTier records how much semantic evidence backs an analysis result.
type FidelityTier string

const (
	FidelityUnknown    FidelityTier = "unknown"
	FidelityStructural FidelityTier = "structural"
	FidelitySemantic   FidelityTier = "semantic"
	FidelityCompiled   FidelityTier = "compiled"
)

// AnalysisStage is the current coarse-grained stage of one analysis run.
type AnalysisStage string

const (
	StagePending           AnalysisStage = "pending"
	StageSourceDownload    AnalysisStage = "source_download"
	StageDetect            AnalysisStage = "detect"
	StageStructuralExtract AnalysisStage = "structural_extract"
	StageSemanticExtract   AnalysisStage = "semantic_extract"
	StageCompiledExtract   AnalysisStage = "compiled_extract"
	StageFingerprint       AnalysisStage = "fingerprint"
	StageGraphWrite        AnalysisStage = "graph_write"
	StageCompleted         AnalysisStage = "completed"
)

// FailureClass is a stable, queryable failure taxonomy for analyzer failures.
type FailureClass string

const (
	FailureUnknown              FailureClass = "unknown"
	FailureTimeout              FailureClass = "timeout"
	FailureToolchainMissing     FailureClass = "toolchain_missing"
	FailureDependencyResolution FailureClass = "dependency_resolution_failed"
	FailureCompileError         FailureClass = "compile_error"
	FailurePackageLoad          FailureClass = "package_load_failed"
	FailureAnalyzerCrash        FailureClass = "analyzer_crash"
	FailureUnsupportedLanguage  FailureClass = "unsupported_language"
	FailureGraphWrite           FailureClass = "graph_write_failed"
	FailureCanceled             FailureClass = "canceled"
)

// Diagnostic is stored with analysis_runs so operators can inspect failures
// without scraping worker logs.
type Diagnostic struct {
	Stage       AnalysisStage `json:"stage,omitempty"`
	Class       FailureClass  `json:"class,omitempty"`
	Language    string        `json:"language,omitempty"`
	Analyzer    string        `json:"analyzer,omitempty"`
	Message     string        `json:"message,omitempty"`
	Recoverable bool          `json:"recoverable,omitempty"`
}

// CapabilityManifest describes what the current IR can and cannot support.
type CapabilityManifest struct {
	Tier              FidelityTier `json:"tier"`
	Language          string       `json:"language,omitempty"`
	Analyzer          string       `json:"analyzer,omitempty"`
	StructuralSymbols bool         `json:"structural_symbols"`
	TypeResolution    bool         `json:"type_resolution"`
	CallGraph         bool         `json:"call_graph"`
	CFG               bool         `json:"cfg"`
	DataFlow          bool         `json:"data_flow"`
	Partial           bool         `json:"partial,omitempty"`
	Notes             []string     `json:"notes,omitempty"`
}

// RunMetadata is the worker-facing metadata that travels with an IR result.
type RunMetadata struct {
	Tier         FidelityTier       `json:"tier"`
	Stage        AnalysisStage      `json:"stage"`
	Language     string             `json:"language,omitempty"`
	Analyzer     string             `json:"analyzer,omitempty"`
	Capabilities CapabilityManifest `json:"capabilities"`
	Diagnostics  []Diagnostic       `json:"diagnostics,omitempty"`
}

// MetadataAnalyzer is implemented by analyzers that can describe the fidelity
// and diagnostics of their output directly.
type MetadataAnalyzer interface {
	AnalyzeWithMetadata(ctx context.Context, rootDir string) (*irv1.AnalysisResult, RunMetadata, error)
}

// OptionsMetadataAnalyzer is the metadata-aware sibling of worker.OptionsAnalyzer.
type OptionsMetadataAnalyzer interface {
	AnalyzeWithOptionsAndMetadata(ctx context.Context, rootDir string, rawOptions json.RawMessage) (*irv1.AnalysisResult, RunMetadata, error)
}

// DefaultRunMetadata builds conservative metadata for legacy analyzers.
func DefaultRunMetadata(language string, az any) RunMetadata {
	name := AnalyzerName(az)
	tier := DefaultFidelityTier(name, language)
	stage := StageForTier(tier)
	capabilities := CapabilityManifest{
		Tier:              tier,
		Language:          strings.TrimSpace(language),
		Analyzer:          name,
		StructuralSymbols: true,
		TypeResolution:    tier == FidelitySemantic || tier == FidelityCompiled,
		CallGraph:         tier == FidelitySemantic || tier == FidelityCompiled,
		CFG:               tier == FidelitySemantic || tier == FidelityCompiled,
		DataFlow:          tier == FidelitySemantic || tier == FidelityCompiled,
	}
	if tier == FidelityStructural {
		capabilities.CallGraph = false
		capabilities.CFG = false
		capabilities.DataFlow = false
		capabilities.TypeResolution = false
	}
	return RunMetadata{
		Tier:         tier,
		Stage:        stage,
		Language:     strings.TrimSpace(language),
		Analyzer:     name,
		Capabilities: capabilities,
	}
}

// FinalizeRunMetadata fills any metadata gaps from the IR and selected analyzer.
func FinalizeRunMetadata(meta RunMetadata, result *irv1.AnalysisResult, language string, az any) RunMetadata {
	if strings.TrimSpace(meta.Language) == "" {
		if result != nil && strings.TrimSpace(result.GetLanguage()) != "" {
			meta.Language = strings.TrimSpace(result.GetLanguage())
		} else {
			meta.Language = strings.TrimSpace(language)
		}
	}
	if strings.TrimSpace(meta.Analyzer) == "" {
		meta.Analyzer = AnalyzerName(az)
		if result != nil && strings.TrimSpace(result.GetAnalyzerVersion()) != "" {
			meta.Analyzer = strings.TrimSpace(result.GetAnalyzerVersion())
		}
	}
	if meta.Tier == "" {
		meta.Tier = DefaultFidelityTier(meta.Analyzer, meta.Language)
	}
	if meta.Stage == "" {
		meta.Stage = StageForTier(meta.Tier)
	}
	if meta.Capabilities.Tier == "" {
		meta.Capabilities = DefaultRunMetadata(meta.Language, az).Capabilities
	}
	meta.Capabilities.Tier = meta.Tier
	if strings.TrimSpace(meta.Capabilities.Language) == "" {
		meta.Capabilities.Language = meta.Language
	}
	if strings.TrimSpace(meta.Capabilities.Analyzer) == "" {
		meta.Capabilities.Analyzer = meta.Analyzer
	}
	return meta
}

// AnalyzerName returns the stable registry/runtime name for an analyzer.
func AnalyzerName(az any) string {
	if az == nil {
		return ""
	}
	languageAnalyzer, ok := az.(interface{ Language() string })
	if !ok {
		return ""
	}
	return strings.TrimSpace(languageAnalyzer.Language())
}

// DefaultFidelityTier maps known analyzer adapters to a conservative tier.
func DefaultFidelityTier(analyzerName, language string) FidelityTier {
	name := strings.ToLower(strings.TrimSpace(analyzerName))
	lang := strings.ToLower(strings.TrimSpace(language))
	switch {
	case name == "" && lang == "":
		return FidelityUnknown
	case name == LanguageGo:
		return FidelitySemantic
	case name == "java-jdt", name == "java-sootup", strings.HasPrefix(name, "joern-"), name == "rust-analyzer", name == "typescript-tsc":
		return FidelitySemantic
	case name == LanguageJava || name == LanguageC || name == LanguageCpp || name == LanguagePython || name == LanguageRust:
		return FidelityStructural
	case name == "polyglot":
		return FidelityStructural
	default:
		if name == lang {
			return FidelityStructural
		}
		return FidelitySemantic
	}
}

// StageForTier returns the extraction stage implied by a fidelity tier.
func StageForTier(tier FidelityTier) AnalysisStage {
	switch tier {
	case FidelityStructural:
		return StageStructuralExtract
	case FidelityCompiled:
		return StageCompiledExtract
	case FidelitySemantic:
		return StageSemanticExtract
	default:
		return StageDetect
	}
}

// ClassifyAnalysisError converts free-form analyzer errors to a stable class.
func ClassifyAnalysisError(language string, stage AnalysisStage, err error) Diagnostic {
	msg := ""
	if err != nil {
		msg = err.Error()
	}
	class := FailureUnknown
	lower := strings.ToLower(msg)
	switch {
	case err == nil:
		class = FailureUnknown
	case errors.Is(err, context.Canceled), strings.Contains(lower, "context canceled"):
		class = FailureCanceled
	case errors.Is(err, context.DeadlineExceeded), strings.Contains(lower, "timed out"), strings.Contains(lower, "deadline exceeded"):
		class = FailureTimeout
	case strings.Contains(lower, "unsupported language"):
		class = FailureUnsupportedLanguage
	case strings.Contains(lower, "failed to load packages"), strings.Contains(lower, "go list"), strings.Contains(lower, "packages.load"):
		class = FailurePackageLoad
	case strings.Contains(lower, "package ") && strings.Contains(lower, " does not exist"):
		class = FailureDependencyResolution
	case strings.Contains(lower, "cannot find symbol"), strings.Contains(lower, "symbol not found"), strings.Contains(lower, "missing dependency"):
		class = FailureDependencyResolution
	case strings.Contains(lower, "duplicate class"), strings.Contains(lower, "compilation failed"), strings.Contains(lower, "100 errors"), strings.Contains(lower, "compile"):
		class = FailureCompileError
	case strings.Contains(lower, "executable file not found"), strings.Contains(lower, "no such file or directory"), strings.Contains(lower, "toolchain"):
		class = FailureToolchainMissing
	case strings.Contains(lower, "failed to write to neo4j"), strings.Contains(lower, "graph write"):
		class = FailureGraphWrite
	case strings.Contains(lower, "panic"), strings.Contains(lower, "fatal error"), strings.Contains(lower, "segmentation violation"):
		class = FailureAnalyzerCrash
	}
	return Diagnostic{
		Stage:       stage,
		Class:       class,
		Language:    strings.TrimSpace(language),
		Message:     msg,
		Recoverable: class == FailureTimeout || class == FailureDependencyResolution || class == FailurePackageLoad || class == FailureCompileError,
	}
}

// MarshalCapabilities returns a valid JSON object string for DB storage.
func MarshalCapabilities(capabilities CapabilityManifest) string {
	if capabilities.Tier == "" {
		capabilities.Tier = FidelityUnknown
	}
	payload, err := json.Marshal(capabilities)
	if err != nil {
		return "{}"
	}
	return string(payload)
}

// MarshalDiagnostics returns a valid JSON array string for DB storage.
func MarshalDiagnostics(diagnostics []Diagnostic) string {
	if diagnostics == nil {
		diagnostics = []Diagnostic{}
	}
	payload, err := json.Marshal(diagnostics)
	if err != nil {
		return "[]"
	}
	return string(payload)
}

// AppendDiagnostic appends one diagnostic without losing existing metadata.
func AppendDiagnostic(meta RunMetadata, diagnostic Diagnostic) RunMetadata {
	if diagnostic.Class == "" && diagnostic.Message == "" {
		return meta
	}
	if diagnostic.Stage == "" {
		diagnostic.Stage = meta.Stage
	}
	if diagnostic.Language == "" {
		diagnostic.Language = meta.Language
	}
	if diagnostic.Analyzer == "" {
		diagnostic.Analyzer = meta.Analyzer
	}
	meta.Diagnostics = append(meta.Diagnostics, diagnostic)
	meta.Capabilities.Partial = true
	return meta
}

func (f FailureClass) Errorf(format string, args ...any) error {
	return fmt.Errorf("%s: %s", f, fmt.Sprintf(format, args...))
}
