package rag

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

type fakeSourceFiles map[string]string

func (f fakeSourceFiles) GetContentByProjectID(_ context.Context, _ string, filePath string) (string, error) {
	content, ok := f[filePath]
	if !ok {
		return "", fmt.Errorf("missing file %s", filePath)
	}
	return content, nil
}

func TestContextAssemblerInjectsParentSnippetViaReader(t *testing.T) {
	const projectID = "proj-1"
	const filePath = "server.go"
	files := fakeSourceFiles{
		filePath: strings.Join([]string{
			"package main",
			"",
			"type Server struct {",
			"\tName string",
			"}",
			"",
			"func (s *Server) Start() {",
			"\trun()",
			"}",
		}, "\n"),
	}
	parent := &memstore.ParentEntityFake{
		Parents: map[string]map[string]query.ParentEntity{
			projectID: {
				"method:server.Start": {
					Name:      "Server",
					File:      filePath,
					StartLine: 3,
					EndLine:   5,
				},
			},
		},
	}
	assembler := NewContextAssembler(files, parent, 12000)

	contextText, err := assembler.Assemble(context.Background(), projectID, []RetrievalResult{{
		EntityID:   "method:server.Start",
		Name:       "Start",
		EntityType: "Method",
		File:       filePath,
		StartLine:  7,
		EndLine:    9,
		Score:      0.9,
	}}, "")
	if err != nil {
		t.Fatalf("Assemble returned error: %v", err)
	}

	for _, want := range []string{
		"// parent: Server (server.go)",
		"type Server struct",
		"// --- method implementation ---",
		"func (s *Server) Start()",
	} {
		if !strings.Contains(contextText, want) {
			t.Fatalf("context missing %q:\n%s", want, contextText)
		}
	}
	if len(parent.Calls) != 1 || parent.Calls[0].ProjectID != projectID || parent.Calls[0].EntityID != "method:server.Start" {
		t.Fatalf("parent calls = %#v, want one call for method:server.Start", parent.Calls)
	}
}
