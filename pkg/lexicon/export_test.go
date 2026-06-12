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
			EntryKind:  models.LexiconEntryKindConcept,
			Term:       "ArtifactRun",
			Category:   models.LexiconCategoryPattern,
			Definition: "四轨产物运行记录",
			Usage:      "artifact_runs 记录四轨状态，lexicon 轨必须同时发布结构化行和 Space 文件",
			Aliases:    `["run","artifact_runs"]`,
			Domain:     "artifact",
			Scope:      models.LexiconScopeModule,
			ScopeRef:   "pkg/artifact",
			Evidence:   `[{"file":"pkg/artifact/processor.go","start_line":42}]`,
		},
		{
			ID:         uuid.New(),
			EntryKind:  models.LexiconEntryKindSymbol,
			Term:       "LexiconHandler",
			Definition: "struct LexiconHandler 是 pkg/artifact/handlers.go 中的导出实现符号。",
			Aliases:    `[]`,
			Scope:      models.LexiconScopeFile,
			ScopeRef:   "pkg/artifact/handlers.go",
			Evidence:   `[{"file":"pkg/artifact/handlers.go","start_line":127}]`,
		},
	}

	md, err := ExportMarkdown(terms)
	if err != nil {
		t.Fatalf("ExportMarkdown: %v", err)
	}
	if !strings.Contains(md, "## Reconstruction Prompt") || !strings.Contains(md, "### module: pkg/artifact") {
		t.Fatalf("markdown missing reconstruction prompt:\n%s", md)
	}
	if !strings.Contains(md, "ArtifactRun：artifact_runs 记录四轨状态") {
		t.Fatalf("markdown reconstruction prompt missing term usage:\n%s", md)
	}
	if !strings.Contains(md, "| term | category | definition | usage | aliases | domain | scope | scope_ref | evidence |") {
		t.Fatalf("markdown header missing columns:\n%s", md)
	}
	if !strings.Contains(md, "ArtifactRun") || !strings.Contains(md, "pkg/artifact/processor.go") {
		t.Fatalf("markdown missing row content:\n%s", md)
	}
	if strings.Contains(md, "LexiconHandler") {
		t.Fatalf("concept markdown leaked symbol row:\n%s", md)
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
	wantHeader := []string{"term", "category", "definition", "usage", "aliases", "domain", "scope", "scope_ref", "evidence"}
	for i, want := range wantHeader {
		if records[0][i] != want {
			t.Fatalf("csv header[%d] = %q, want %q", i, records[0][i], want)
		}
	}
	if records[1][1] != models.LexiconCategoryPattern || !strings.Contains(records[1][3], "Space 文件") {
		t.Fatalf("csv row missing category/usage: %#v", records[1])
	}
	if len(records) != 2 || records[1][0] != "ArtifactRun" {
		t.Fatalf("concept csv leaked symbol rows: %#v", records)
	}

	symbolMD, err := ExportSymbolsMarkdown(terms)
	if err != nil {
		t.Fatalf("ExportSymbolsMarkdown: %v", err)
	}
	if !strings.Contains(symbolMD, "# 符号册") || !strings.Contains(symbolMD, "LexiconHandler") {
		t.Fatalf("symbols markdown missing symbol row:\n%s", symbolMD)
	}
	if strings.Contains(symbolMD, "ArtifactRun") || strings.Contains(symbolMD, "category") || strings.Contains(symbolMD, "usage") {
		t.Fatalf("symbols markdown leaked concept shape:\n%s", symbolMD)
	}
	symbolCSV, err := ExportSymbolsCSV(terms)
	if err != nil {
		t.Fatalf("ExportSymbolsCSV: %v", err)
	}
	symbolRecords, err := csv.NewReader(bytes.NewReader(symbolCSV)).ReadAll()
	if err != nil {
		t.Fatalf("symbols csv parse: %v", err)
	}
	wantSymbolHeader := []string{"term", "definition", "scope", "scope_ref", "evidence"}
	if len(symbolRecords) != 2 {
		t.Fatalf("symbols csv records = %d, want 2", len(symbolRecords))
	}
	for i, want := range wantSymbolHeader {
		if symbolRecords[0][i] != want {
			t.Fatalf("symbols csv header[%d] = %q, want %q", i, symbolRecords[0][i], want)
		}
	}
	if symbolRecords[1][0] != "LexiconHandler" || strings.Contains(strings.Join(symbolRecords[0], ","), "category") {
		t.Fatalf("unexpected symbols csv: %#v", symbolRecords)
	}
}
