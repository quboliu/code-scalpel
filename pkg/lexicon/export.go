package lexicon

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var exportColumns = []string{"term", "definition", "aliases", "domain", "scope", "scope_ref", "evidence"}

func ExportMarkdown(terms []models.LexiconTerm) (string, error) {
	var b strings.Builder
	b.WriteString("# 术语册\n\n")
	b.WriteString("| term | definition | aliases | domain | scope | scope_ref | evidence |\n")
	b.WriteString("| --- | --- | --- | --- | --- | --- | --- |\n")
	for _, term := range terms {
		row, err := exportRow(term)
		if err != nil {
			return "", err
		}
		b.WriteString("| ")
		b.WriteString(markdownCell(row["term"]))
		b.WriteString(" | ")
		b.WriteString(markdownCell(row["definition"]))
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
	var b bytes.Buffer
	w := csv.NewWriter(&b)
	if err := w.Write(exportColumns); err != nil {
		return nil, err
	}
	for _, term := range terms {
		row, err := exportRow(term)
		if err != nil {
			return nil, err
		}
		if err := w.Write([]string{
			row["term"],
			row["definition"],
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

func exportRow(term models.LexiconTerm) (map[string]string, error) {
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
		"definition": term.Definition,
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
