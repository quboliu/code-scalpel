package lexicon

import (
	"bytes"
	"encoding/csv"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestExportMarkdownAndCSV(t *testing.T) {
	terms := []models.LexiconTerm{
		{
			ID:         uuid.New(),
			Term:       "ArtifactRun",
			Definition: "四轨产物运行记录",
			Aliases:    `["run","artifact_runs"]`,
			Domain:     "artifact",
			Scope:      models.LexiconScopeModule,
			ScopeRef:   "pkg/artifact",
			Evidence:   `[{"file":"pkg/artifact/processor.go","start_line":42}]`,
		},
	}

	md, err := ExportMarkdown(terms)
	if err != nil {
		t.Fatalf("ExportMarkdown: %v", err)
	}
	if !strings.Contains(md, "| term | definition | aliases | domain | scope | scope_ref | evidence |") {
		t.Fatalf("markdown header missing columns:\n%s", md)
	}
	if !strings.Contains(md, "ArtifactRun") || !strings.Contains(md, "pkg/artifact/processor.go") {
		t.Fatalf("markdown missing row content:\n%s", md)
	}

	csvBytes, err := ExportCSV(terms)
	if err != nil {
		t.Fatalf("ExportCSV: %v", err)
	}
	records, err := csv.NewReader(bytes.NewReader(csvBytes)).ReadAll()
	if err != nil {
		t.Fatalf("csv parse: %v", err)
	}
	if len(records) != 2 {
		t.Fatalf("csv records = %d, want 2", len(records))
	}
	wantHeader := []string{"term", "definition", "aliases", "domain", "scope", "scope_ref", "evidence"}
	for i, want := range wantHeader {
		if records[0][i] != want {
			t.Fatalf("csv header[%d] = %q, want %q", i, records[0][i], want)
		}
	}
}
