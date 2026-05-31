package paradigm

import (
	"encoding/json"
	"fmt"
	"strings"
)

// Normalize routes stored template data by schema_version and returns a typed,
// default-filled paradigm document. Future schema versions fail closed because
// a schema migration must be explicit before agents consume the contract.
func Normalize(schemaVersion int, paradigmJSON string, bodyMarkdown string) (ParadigmDoc, error) {
	switch schemaVersion {
	case SchemaVersionLegacyMarkdown:
		doc := legacyMarkdownParadigm(bodyMarkdown)
		fillDefaults(&doc)
		if err := Validate(doc); err != nil {
			return ParadigmDoc{}, err
		}
		return doc, nil
	case SchemaVersionParadigmDoc:
		raw := strings.TrimSpace(paradigmJSON)
		if raw == "" {
			raw = "{}"
		}
		var doc ParadigmDoc
		if err := json.Unmarshal([]byte(raw), &doc); err != nil {
			return ParadigmDoc{}, fmt.Errorf("parse paradigm_json schema_version=1: %w", err)
		}
		fillDefaults(&doc)
		if err := Validate(doc); err != nil {
			return ParadigmDoc{}, err
		}
		return doc, nil
	default:
		return ParadigmDoc{}, fmt.Errorf("unsupported paradigm schema_version %d", schemaVersion)
	}
}

func legacyMarkdownParadigm(bodyMarkdown string) ParadigmDoc {
	sections := markdownOutlineSections(bodyMarkdown)
	return ParadigmDoc{
		Guidance: "",
		Outline: &Outline{
			Enabled:  len(sections) > 0,
			Sections: sections,
		},
	}
}

func fillDefaults(doc *ParadigmDoc) {
	if doc.Outline == nil {
		doc.Outline = &Outline{}
	}
	if doc.StructureParadigm.Progression == nil {
		doc.StructureParadigm.Progression = []string{}
	}
	if doc.StructureParadigm.SectionRoles == nil {
		doc.StructureParadigm.SectionRoles = []SectionRole{}
	}
	for i := range doc.StructureParadigm.SectionRoles {
		if doc.StructureParadigm.SectionRoles[i].MustInclude == nil {
			doc.StructureParadigm.SectionRoles[i].MustInclude = []string{}
		}
		if doc.StructureParadigm.SectionRoles[i].Avoid == nil {
			doc.StructureParadigm.SectionRoles[i].Avoid = []string{}
		}
	}

	if doc.FormatRules.Tone == nil {
		doc.FormatRules.Tone = []string{}
	}
	if doc.FormatRules.Must == nil {
		doc.FormatRules.Must = []string{}
	}
	if doc.FormatRules.Avoid == nil {
		doc.FormatRules.Avoid = []string{}
	}

	if doc.ReasoningPattern.ClaimFlow == nil {
		doc.ReasoningPattern.ClaimFlow = []string{}
	}
	if doc.ReasoningPattern.EvidencePolicy == nil {
		doc.ReasoningPattern.EvidencePolicy = []string{}
	}

	if doc.Outline.Sections == nil {
		doc.Outline.Sections = []OutlineSection{}
	}

	if doc.AgentMeta.MetaVersion == 0 && !doc.AgentMeta.metaVersionSet {
		doc.AgentMeta.MetaVersion = 1
	}
	if doc.AgentMeta.Applicability.UseWhen == nil {
		doc.AgentMeta.Applicability.UseWhen = []string{}
	}
	if doc.AgentMeta.Applicability.AvoidWhen == nil {
		doc.AgentMeta.Applicability.AvoidWhen = []string{}
	}
	if doc.AgentMeta.Priority == nil && !doc.AgentMeta.prioritySet {
		doc.AgentMeta.Priority = DefaultPriority()
	}
	if doc.AgentMeta.Constraints.Must == nil {
		doc.AgentMeta.Constraints.Must = []string{}
	}
	if doc.AgentMeta.Constraints.Should == nil {
		doc.AgentMeta.Constraints.Should = []string{}
	}
	if doc.AgentMeta.Constraints.Avoid == nil {
		doc.AgentMeta.Constraints.Avoid = []string{}
	}
	if doc.AgentMeta.StyleProfile.Tone == nil {
		doc.AgentMeta.StyleProfile.Tone = []string{}
	}
	if doc.AgentMeta.StyleProfile.Format == nil {
		doc.AgentMeta.StyleProfile.Format = []string{}
	}
	if doc.AgentMeta.StyleProfile.Evidence == nil {
		doc.AgentMeta.StyleProfile.Evidence = []string{}
	}
	for i := range doc.AgentMeta.Moves {
		if doc.AgentMeta.Moves[i].Inputs == nil {
			doc.AgentMeta.Moves[i].Inputs = []string{}
		}
		if doc.AgentMeta.Moves[i].Outputs == nil {
			doc.AgentMeta.Moves[i].Outputs = []string{}
		}
	}
}

func markdownOutlineSections(markdown string) []OutlineSection {
	var sections []OutlineSection
	inFence := false
	fenceMarker := ""

	for _, line := range strings.Split(markdown, "\n") {
		trimmedLeft := strings.TrimLeft(line, " \t")
		if isFenceLine(trimmedLeft, "```") || isFenceLine(trimmedLeft, "~~~") {
			marker := trimmedLeft[:3]
			if !inFence {
				inFence = true
				fenceMarker = marker
			} else if marker == fenceMarker {
				inFence = false
				fenceMarker = ""
			}
			continue
		}
		if inFence {
			continue
		}

		level, title, ok := parseATXHeading(line)
		if !ok {
			continue
		}
		sections = append(sections, OutlineSection{
			Level:    level,
			Title:    title,
			Purpose:  "",
			Required: true,
		})
	}

	return sections
}

func isFenceLine(line, marker string) bool {
	return strings.HasPrefix(line, marker)
}

func parseATXHeading(line string) (int, string, bool) {
	trimmed := strings.TrimLeft(line, " \t")
	level := 0
	for level < len(trimmed) && level < 6 && trimmed[level] == '#' {
		level++
	}
	if level == 0 {
		return 0, "", false
	}
	if level < len(trimmed) {
		next := trimmed[level]
		if next != ' ' && next != '\t' {
			return 0, "", false
		}
	}

	title := strings.TrimSpace(trimmed[level:])
	title = strings.TrimSpace(strings.TrimRight(title, "#"))
	if title == "" {
		return 0, "", false
	}
	return level, title, true
}
