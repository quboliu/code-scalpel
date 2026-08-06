package lexicon

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var exportColumns = []string{"term", "category", "definition", "usage", "aliases", "domain", "scope", "scope_ref", "evidence"}
var symbolExportColumns = []string{"term", "definition", "scope", "scope_ref", "evidence"}

func ExportMarkdown(terms []models.LexiconTerm) (string, error) {
	terms = filterTermsByEntryKind(terms, models.LexiconEntryKindConcept)
	var b strings.Builder
	b.WriteString("# 术语册\n\n")
	writeReconstructionPrompts(&b, terms)
	b.WriteString("## Terms\n\n")
	b.WriteString("| term | category | definition | usage | aliases | domain | scope | scope_ref | evidence |\n")
	b.WriteString("| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n")
	for i := range terms {
		row, err := exportRow(&terms[i])
		if err != nil {
			return "", err
		}
		b.WriteString("| ")
		b.WriteString(markdownCell(row["term"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["category"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["definition"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["usage"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["aliases"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["domain"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["scope"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["scope_ref"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["evidence"]))
		b.WriteString(" |\n")
	}
	return b.String(), nil
}

func ExportCSV(terms []models.LexiconTerm) ([]byte, error) {
	terms = filterTermsByEntryKind(terms, models.LexiconEntryKindConcept)
	var b bytes.Buffer
	w := csv.NewWriter(&b)
	if err := w.Write(exportColumns); err != nil {
		return nil, err
	}
	for i := range terms {
		row, err := exportRow(&terms[i])
		if err != nil {
			return nil, err
		}
		if err := w.Write([]string{
			row["term"],
			row["category"],
			row["definition"],
			row["usage"],
			row["aliases"],
			row["domain"],
			row["scope"],
			row["scope_ref"],
			row["evidence"],
		}); err != nil {
			return nil, err
		}
	}
	w.Flush()
	return b.Bytes(), w.Error()
}

func ExportSymbolsMarkdown(terms []models.LexiconTerm) (string, error) {
	terms = filterTermsByEntryKind(terms, models.LexiconEntryKindSymbol)
	var b strings.Builder
	b.WriteString("# 符号册\n\n")
	b.WriteString("| term | definition | scope | scope_ref | evidence |\n")
	b.WriteString("| --- | --- | --- | --- | --- |\n")
	for i := range terms {
		row, err := exportRow(&terms[i])
		if err != nil {
			return "", err
		}
		b.WriteString("| ")
		b.WriteString(markdownCell(row["term"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["definition"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["scope"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["scope_ref"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["evidence"]))
		b.WriteString(" |\n")
	}
	return b.String(), nil
}

func ExportSymbolsCSV(terms []models.LexiconTerm) ([]byte, error) {
	terms = filterTermsByEntryKind(terms, models.LexiconEntryKindSymbol)
	var b bytes.Buffer
	w := csv.NewWriter(&b)
	if err := w.Write(symbolExportColumns); err != nil {
		return nil, err
	}
	for i := range terms {
		row, err := exportRow(&terms[i])
		if err != nil {
			return nil, err
		}
		if err := w.Write([]string{
			row["term"],
			row["definition"],
			row["scope"],
			row["scope_ref"],
			row["evidence"],
		}); err != nil {
			return nil, err
		}
	}
	w.Flush()
	return b.Bytes(), w.Error()
}

func filterTermsByEntryKind(terms []models.LexiconTerm, entryKind string) []models.LexiconTerm {
	out := make([]models.LexiconTerm, 0, len(terms))
	for i := range terms {
		term := terms[i]
		kind := strings.TrimSpace(term.EntryKind)
		if entryKind == models.LexiconEntryKindConcept && kind == "" {
			out = append(out, term)
			continue
		}
		if kind == entryKind {
			out = append(out, term)
		}
	}
	return out
}

func writeReconstructionPrompts(b *strings.Builder, terms []models.LexiconTerm) {
	b.WriteString("## Reconstruction Prompt\n\n")
	if len(terms) == 0 {
		b.WriteString("_无可用词条。_\n\n")
		return
	}
	current := ""
	for i := range terms {
		term := terms[i]
		key := term.Scope + ": " + term.ScopeRef
		if key != current {
			if current != "" {
				b.WriteString("\n")
			}
			current = key
			b.WriteString("### ")
			b.WriteString(markdownInline(key))
			b.WriteString("\n\n")
			b.WriteString("复现该 scope 时，应保留以下专业词汇与项目体现：")
		}
		b.WriteString(" ")
		b.WriteString(markdownInline(term.Term))
		b.WriteString("：")
		b.WriteString(markdownInline(term.Usage))
		b.WriteString("。")
	}
	b.WriteString("\n\n")
}

func exportRow(term *models.LexiconTerm) (map[string]string, error) {
	aliases, err := compactJSONArray(term.Aliases)
	if err != nil {
		return nil, fmt.Errorf("term %s aliases: %w", term.Term, err)
	}
	evidence, err := compactJSONArray(term.Evidence)
	if err != nil {
		return nil, fmt.Errorf("term %s evidence: %w", term.Term, err)
	}
	return map[string]string{
		"term":       term.Term,
		"category":   term.Category,
		"definition": term.Definition,
		"usage":      term.Usage,
		"aliases":    aliases,
		"domain":     term.Domain,
		"scope":      term.Scope,
		"scope_ref":  term.ScopeRef,
		"evidence":   evidence,
	}, nil
}

func compactJSONArray(raw string) (string, error) {
	if strings.TrimSpace(raw) == "" {
		return "[]", nil
	}
	var parsed any
	if err := json.Unmarshal([]byte(raw), &parsed); err != nil {
		return "", err
	}
	out, err := json.Marshal(parsed)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func markdownCell(value string) string {
	value = strings.ReplaceAll(value, "\r\n", "<br>")
	value = strings.ReplaceAll(value, "\n", "<br>")
	value = strings.ReplaceAll(value, "|", "\\|")
	return value
}

func markdownInline(value string) string {
	value = strings.ReplaceAll(value, "\r\n", " ")
	value = strings.ReplaceAll(value, "\n", " ")
	return strings.Join(strings.Fields(value), " ")
}
