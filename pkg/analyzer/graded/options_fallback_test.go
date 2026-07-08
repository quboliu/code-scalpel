package graded

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// fakeOptionsAnalyzer 是一个实现 options 契约的假 primary，可按需在 Analyze /
// AnalyzeWithOptions 两条路径分别注入失败，用于验证 graded 的降级语义。
type fakeOptionsAnalyzer struct {
	language     string
	optionsErr   error
	optionsCalls int
	plainResult  *irv1.AnalysisResult
}

func (f *fakeOptionsAnalyzer) Language() string              { return f.language }
func (f *fakeOptionsAnalyzer) SupportedExtensions() []string { return []string{".go"} }

func (f *fakeOptionsAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	return f.plainResult, nil
}

func (f *fakeOptionsAnalyzer) AnalyzeWithOptions(ctx context.Context, rootDir string, options json.RawMessage) (*irv1.AnalysisResult, error) {
	f.optionsCalls++
	if f.optionsErr != nil {
		return nil, f.optionsErr
	}
	return &irv1.AnalysisResult{ProjectId: "primary-options", Language: f.language}, nil
}

// fakeStructural 模拟结构化 Tree-sitter fallback。
type fakeStructural struct {
	result *irv1.AnalysisResult
	err    error
	calls  int
}

func (f *fakeStructural) Language() string              { return "go" }
func (f *fakeStructural) SupportedExtensions() []string { return []string{".go"} }
func (f *fakeStructural) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	f.calls++
	return f.result, f.err
}

// 编译期确认 *Analyzer 满足 options 契约（sandbox / worker 侧靠此断言路由）。
var _ optionsCapable = (*Analyzer)(nil)

func TestAnalyzeWithOptionsFallsBackOnPrimaryFailure(t *testing.T) {
	primary := &fakeOptionsAnalyzer{language: "go", optionsErr: errors.New("ssa boom")}
	structural := &fakeStructural{result: &irv1.AnalysisResult{ProjectId: "structural-fallback", Language: "go"}}
	a := &Analyzer{language: "go", primary: primary, fallback: structural}

	got, err := a.AnalyzeWithOptions(context.Background(), "dir", json.RawMessage(`{"algorithm":"rta"}`))
	if err != nil {
		t.Fatalf("AnalyzeWithOptions() error = %v, want nil (structural fallback)", err)
	}
	if got == nil || got.GetProjectId() != "structural-fallback" {
		t.Fatalf("AnalyzeWithOptions() result = %v, want structural fallback", got)
	}
	if primary.optionsCalls != 1 {
		t.Fatalf("primary AnalyzeWithOptions called %d times, want 1", primary.optionsCalls)
	}
	if structural.calls != 1 {
		t.Fatalf("structural fallback called %d times, want 1", structural.calls)
	}
}

func TestAnalyzeWithOptionsHonorsOptionsOnSuccess(t *testing.T) {
	primary := &fakeOptionsAnalyzer{language: "go"}
	structural := &fakeStructural{result: &irv1.AnalysisResult{ProjectId: "structural-fallback"}}
	a := &Analyzer{language: "go", primary: primary, fallback: structural}

	got, err := a.AnalyzeWithOptions(context.Background(), "dir", json.RawMessage(`{"algorithm":"rta"}`))
	if err != nil {
		t.Fatalf("AnalyzeWithOptions() error = %v, want nil", err)
	}
	if got.GetProjectId() != "primary-options" {
		t.Fatalf("AnalyzeWithOptions() result = %q, want primary-options", got.GetProjectId())
	}
	if structural.calls != 0 {
		t.Fatalf("structural fallback should not run on success, ran %d times", structural.calls)
	}
}

func TestAnalyzeWithOptionsCanceledContextSkipsFallback(t *testing.T) {
	primary := &fakeOptionsAnalyzer{language: "go", optionsErr: errors.New("canceled")}
	structural := &fakeStructural{result: &irv1.AnalysisResult{ProjectId: "structural-fallback"}}
	a := &Analyzer{language: "go", primary: primary, fallback: structural}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err := a.AnalyzeWithOptions(ctx, "dir", json.RawMessage(`{"algorithm":"rta"}`))
	if err == nil {
		t.Fatal("AnalyzeWithOptions() error = nil, want primary error on canceled context")
	}
	if structural.calls != 0 {
		t.Fatalf("structural fallback should not run on cancel, ran %d times", structural.calls)
	}
}

func TestAnalyzeWithOptionsEmptyOptionsUsesPlainAnalyze(t *testing.T) {
	plain := &irv1.AnalysisResult{ProjectId: "plain-analyze"}
	primary := &fakeOptionsAnalyzer{language: "go", plainResult: plain}
	structural := &fakeStructural{result: &irv1.AnalysisResult{ProjectId: "structural-fallback"}}
	a := &Analyzer{language: "go", primary: primary, fallback: structural}

	got, err := a.AnalyzeWithOptions(context.Background(), "dir", nil)
	if err != nil {
		t.Fatalf("AnalyzeWithOptions() error = %v, want nil", err)
	}
	if got.GetProjectId() != "plain-analyze" {
		t.Fatalf("AnalyzeWithOptions() result = %q, want plain-analyze", got.GetProjectId())
	}
	if primary.optionsCalls != 0 {
		t.Fatalf("primary AnalyzeWithOptions should not run for empty options, ran %d times", primary.optionsCalls)
	}
}
