package paradigm

import (
	"fmt"
	"strings"
)

type FieldError struct {
	Path    string
	Message string
}

type ValidationError struct {
	Fields []FieldError
}

func (e *ValidationError) Error() string {
	if e == nil || len(e.Fields) == 0 {
		return "paradigm validation failed"
	}
	parts := make([]string, 0, len(e.Fields))
	for _, field := range e.Fields {
		parts = append(parts, fmt.Sprintf("%s: %s", field.Path, field.Message))
	}
	return "paradigm validation failed: " + strings.Join(parts, "; ")
}

// Validate checks the schema_version=1 typed contract after defaults have been
// applied. It reports field paths so callers can point users to the bad member.
func Validate(p ParadigmDoc) error {
	var v validationBuilder

	v.requireStringSlice("structure_paradigm.progression", p.StructureParadigm.Progression)
	v.requireSectionRoleSlice("structure_paradigm.section_roles", p.StructureParadigm.SectionRoles)
	for i, role := range p.StructureParadigm.SectionRoles {
		prefix := fmt.Sprintf("structure_paradigm.section_roles[%d]", i)
		v.requireStringSlice(prefix+".must_include", role.MustInclude)
		v.requireStringSlice(prefix+".avoid", role.Avoid)
	}

	v.requireStringSlice("format_rules.tone", p.FormatRules.Tone)
	v.requireStringSlice("format_rules.must", p.FormatRules.Must)
	v.requireStringSlice("format_rules.avoid", p.FormatRules.Avoid)

	v.requireStringSlice("reasoning_pattern.claim_flow", p.ReasoningPattern.ClaimFlow)
	v.requireStringSlice("reasoning_pattern.evidence_policy", p.ReasoningPattern.EvidencePolicy)

	if p.Outline != nil {
		v.requireOutlineSectionSlice("outline.sections", p.Outline.Sections)
		if p.Outline.Enabled && len(p.Outline.Sections) == 0 {
			v.add("outline.sections", "must not be empty when outline.enabled is true")
		}
		for i, section := range p.Outline.Sections {
			if section.Level < 1 || section.Level > 6 {
				v.add(fmt.Sprintf("outline.sections[%d].level", i), "must be between 1 and 6")
			}
			if strings.TrimSpace(section.Title) == "" {
				v.add(fmt.Sprintf("outline.sections[%d].title", i), "must not be empty")
			}
		}
	}

	if p.AgentMeta.MetaVersion != 1 {
		v.add("agent_meta.meta_version", "must be 1")
	}
	v.requireStringSlice("agent_meta.applicability.use_when", p.AgentMeta.Applicability.UseWhen)
	v.requireStringSlice("agent_meta.applicability.avoid_when", p.AgentMeta.Applicability.AvoidWhen)
	switch {
	case p.AgentMeta.Priority == nil:
		v.add("agent_meta.priority", "is required")
	case len(p.AgentMeta.Priority) == 0:
		v.add("agent_meta.priority", "must not be empty")
	default:
		seen := make(map[string]struct{}, len(p.AgentMeta.Priority))
		for i, axis := range p.AgentMeta.Priority {
			if !knownPriorityAxis(axis) {
				v.add(fmt.Sprintf("agent_meta.priority[%d]", i), fmt.Sprintf("unknown priority axis %q", axis))
			}
			if _, ok := seen[axis]; ok {
				v.add(fmt.Sprintf("agent_meta.priority[%d]", i), fmt.Sprintf("duplicates priority axis %q", axis))
			}
			seen[axis] = struct{}{}
		}
	}
	v.requireStringSlice("agent_meta.constraints.must", p.AgentMeta.Constraints.Must)
	v.requireStringSlice("agent_meta.constraints.should", p.AgentMeta.Constraints.Should)
	v.requireStringSlice("agent_meta.constraints.avoid", p.AgentMeta.Constraints.Avoid)
	v.requireStringSlice("agent_meta.style_profile.tone", p.AgentMeta.StyleProfile.Tone)
	v.requireStringSlice("agent_meta.style_profile.format", p.AgentMeta.StyleProfile.Format)
	v.requireStringSlice("agent_meta.style_profile.evidence", p.AgentMeta.StyleProfile.Evidence)

	for i, move := range p.AgentMeta.Moves {
		prefix := fmt.Sprintf("agent_meta.moves[%d]", i)
		if strings.TrimSpace(move.ID) == "" {
			v.add(prefix+".id", "must not be empty")
		}
		if strings.TrimSpace(move.Goal) == "" {
			v.add(prefix+".goal", "must not be empty")
		}
		v.requireStringSlice(prefix+".inputs", move.Inputs)
		v.requireStringSlice(prefix+".outputs", move.Outputs)
	}

	return v.err()
}

func knownPriorityAxis(axis string) bool {
	switch axis {
	case AxisReasoningPattern, AxisStructureParadigm, AxisFormatRules, AxisOutline:
		return true
	default:
		return false
	}
}

type validationBuilder struct {
	fields []FieldError
}

func (v *validationBuilder) add(path string, message string) {
	v.fields = append(v.fields, FieldError{Path: path, Message: message})
}

func (v *validationBuilder) requireStringSlice(path string, value []string) {
	if value == nil {
		v.add(path, "is required")
	}
}

func (v *validationBuilder) requireSectionRoleSlice(path string, value []SectionRole) {
	if value == nil {
		v.add(path, "is required")
	}
}

func (v *validationBuilder) requireOutlineSectionSlice(path string, value []OutlineSection) {
	if value == nil {
		v.add(path, "is required")
	}
}

func (v *validationBuilder) err() error {
	if len(v.fields) == 0 {
		return nil
	}
	return &ValidationError{Fields: v.fields}
}
