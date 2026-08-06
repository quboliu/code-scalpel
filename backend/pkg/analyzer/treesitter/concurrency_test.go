package treesitter

import (
	"context"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestAnalyzerCanRunConcurrently(t *testing.T) {
	root := t.TempDir()
	for i := 0; i < 20; i++ {
		path := filepath.Join(root, "src", "main", "java", "demo", "Service"+string(rune('A'+i))+".java")
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
		content := "package demo;\nclass Service" + string(rune('A'+i)) + " { void call() {} }\n"
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatalf("write: %v", err)
		}
	}

	analyzer := NewJavaAnalyzer()
	var wg sync.WaitGroup
	errCh := make(chan error, 8)
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			result, err := analyzer.Analyze(context.Background(), root)
			if err != nil {
				errCh <- err
				return
			}
			if len(result.GetNodes()) == 0 {
				errCh <- errNoNodes{}
			}
		}()
	}
	wg.Wait()
	close(errCh)

	for err := range errCh {
		t.Fatalf("Analyze() concurrent error = %v", err)
	}
}

func TestParserCloseIsIdempotentAndPreventsParsing(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "Service.java")
	if err := os.WriteFile(path, []byte("class Service {}\n"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}

	parser := NewJavaAnalyzer().parser.Clone()
	parser.Close()
	parser.Close()

	if _, _, err := parser.ParseFile(context.Background(), path); err == nil {
		t.Fatalf("ParseFile() error = nil, want closed parser error")
	}
}

type errNoNodes struct{}

func (errNoNodes) Error() string {
	return "analysis returned no nodes"
}
