package paradigm

import (
	"encoding/json"
	"fmt"
)

func decodeObject(data []byte, known []string, out any) (ExtensionFields, map[string]json.RawMessage, error) {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, nil, err
	}
	if err := json.Unmarshal(data, out); err != nil {
		return nil, nil, err
	}
	if raw == nil {
		return nil, nil, nil
	}

	knownSet := make(map[string]struct{}, len(known))
	for _, key := range known {
		knownSet[key] = struct{}{}
	}

	extensions := make(ExtensionFields)
	for key, value := range raw {
		if _, ok := knownSet[key]; ok {
			continue
		}
		extensions[key] = cloneRaw(value)
	}
	if len(extensions) == 0 {
		extensions = nil
	}
	return extensions, raw, nil
}

func marshalObject(fields map[string]any, extensions ExtensionFields) ([]byte, error) {
	out := make(map[string]any, len(fields)+len(extensions))
	for key, value := range extensions {
		out[key] = cloneRaw(value)
	}
	for key, value := range fields {
		out[key] = value
	}
	return json.Marshal(out)
}

func cloneRaw(raw json.RawMessage) json.RawMessage {
	if raw == nil {
		return nil
	}
	return append(json.RawMessage(nil), raw...)
}

func marshalError(typeName string, err error) error {
	return fmt.Errorf("marshal %s: %w", typeName, err)
}

func unmarshalError(typeName string, err error) error {
	return fmt.Errorf("unmarshal %s: %w", typeName, err)
}

func (p ParadigmDoc) MarshalJSON() ([]byte, error) {
	fields := map[string]any{
		"guidance":           p.Guidance,
		"structure_paradigm": p.StructureParadigm,
		"format_rules":       p.FormatRules,
		"reasoning_pattern":  p.ReasoningPattern,
		"agent_meta":         p.AgentMeta,
	}
	if p.Outline != nil {
		fields["outline"] = p.Outline
	}
	data, err := marshalObject(fields, p.Extensions)
	if err != nil {
		return nil, marshalError("ParadigmDoc", err)
	}
	return data, nil
}

func (p *ParadigmDoc) UnmarshalJSON(data []byte) error {
	type alias ParadigmDoc
	var a alias
	extensions, _, err := decodeObject(data, []string{
		"guidance",
		"structure_paradigm",
		"format_rules",
		"reasoning_pattern",
		"outline",
		"agent_meta",
	}, &a)
	if err != nil {
		return unmarshalError("ParadigmDoc", err)
	}
	*p = ParadigmDoc(a)
	p.Extensions = extensions
	return nil
}

func (s StructureParadigm) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"summary":       s.Summary,
		"progression":   s.Progression,
		"section_roles": s.SectionRoles,
	}, s.Extensions)
	if err != nil {
		return nil, marshalError("StructureParadigm", err)
	}
	return data, nil
}

func (s *StructureParadigm) UnmarshalJSON(data []byte) error {
	type alias StructureParadigm
	var a alias
	extensions, _, err := decodeObject(data, []string{"summary", "progression", "section_roles"}, &a)
	if err != nil {
		return unmarshalError("StructureParadigm", err)
	}
	*s = StructureParadigm(a)
	s.Extensions = extensions
	return nil
}

func (s SectionRole) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"title":        s.Title,
		"purpose":      s.Purpose,
		"must_include": s.MustInclude,
		"avoid":        s.Avoid,
	}, s.Extensions)
	if err != nil {
		return nil, marshalError("SectionRole", err)
	}
	return data, nil
}

func (s *SectionRole) UnmarshalJSON(data []byte) error {
	type alias SectionRole
	var a alias
	extensions, _, err := decodeObject(data, []string{"title", "purpose", "must_include", "avoid"}, &a)
	if err != nil {
		return unmarshalError("SectionRole", err)
	}
	*s = SectionRole(a)
	s.Extensions = extensions
	return nil
}

func (f FormatRules) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"summary":         f.Summary,
		"tone":            f.Tone,
		"heading_style":   f.HeadingStyle,
		"paragraph_style": f.ParagraphStyle,
		"lists_tables":    f.ListsTables,
		"must":            f.Must,
		"avoid":           f.Avoid,
	}, f.Extensions)
	if err != nil {
		return nil, marshalError("FormatRules", err)
	}
	return data, nil
}

func (f *FormatRules) UnmarshalJSON(data []byte) error {
	type alias FormatRules
	var a alias
	extensions, _, err := decodeObject(data, []string{
		"summary",
		"tone",
		"heading_style",
		"paragraph_style",
		"lists_tables",
		"must",
		"avoid",
	}, &a)
	if err != nil {
		return unmarshalError("FormatRules", err)
	}
	*f = FormatRules(a)
	f.Extensions = extensions
	return nil
}

func (r ReasoningPattern) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"summary":                  r.Summary,
		"claim_flow":               r.ClaimFlow,
		"evidence_policy":          r.EvidencePolicy,
		"tradeoff_style":           r.TradeoffStyle,
		"counterargument_handling": r.CounterargumentHandling,
	}, r.Extensions)
	if err != nil {
		return nil, marshalError("ReasoningPattern", err)
	}
	return data, nil
}

func (r *ReasoningPattern) UnmarshalJSON(data []byte) error {
	type alias ReasoningPattern
	var a alias
	extensions, _, err := decodeObject(data, []string{
		"summary",
		"claim_flow",
		"evidence_policy",
		"tradeoff_style",
		"counterargument_handling",
	}, &a)
	if err != nil {
		return unmarshalError("ReasoningPattern", err)
	}
	*r = ReasoningPattern(a)
	r.Extensions = extensions
	return nil
}

func (o Outline) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"enabled":  o.Enabled,
		"sections": o.Sections,
	}, o.Extensions)
	if err != nil {
		return nil, marshalError("Outline", err)
	}
	return data, nil
}

func (o *Outline) UnmarshalJSON(data []byte) error {
	type alias Outline
	var a alias
	extensions, _, err := decodeObject(data, []string{"enabled", "sections"}, &a)
	if err != nil {
		return unmarshalError("Outline", err)
	}
	*o = Outline(a)
	o.Extensions = extensions
	return nil
}

func (s OutlineSection) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"level":    s.Level,
		"title":    s.Title,
		"purpose":  s.Purpose,
		"required": s.Required,
	}, s.Extensions)
	if err != nil {
		return nil, marshalError("OutlineSection", err)
	}
	return data, nil
}

func (s *OutlineSection) UnmarshalJSON(data []byte) error {
	type alias OutlineSection
	var a alias
	extensions, raw, err := decodeObject(data, []string{"level", "title", "purpose", "required"}, &a)
	if err != nil {
		return unmarshalError("OutlineSection", err)
	}
	*s = OutlineSection(a)
	s.Extensions = extensions
	if raw != nil {
		_, s.requiredSet = raw["required"]
		if !s.requiredSet {
			s.Required = true
		}
	}
	return nil
}

func (a AgentMeta) MarshalJSON() ([]byte, error) {
	fields := map[string]any{
		"meta_version":  a.MetaVersion,
		"summary":       a.Summary,
		"applicability": a.Applicability,
		"priority":      a.Priority,
		"constraints":   a.Constraints,
		"style_profile": a.StyleProfile,
	}
	if a.Moves != nil {
		fields["moves"] = a.Moves
	}
	if a.ReviewChecklist != nil {
		fields["review_checklist"] = a.ReviewChecklist
	}
	data, err := marshalObject(fields, a.Extensions)
	if err != nil {
		return nil, marshalError("AgentMeta", err)
	}
	return data, nil
}

func (a *AgentMeta) UnmarshalJSON(data []byte) error {
	type alias AgentMeta
	var aa alias
	extensions, raw, err := decodeObject(data, []string{
		"meta_version",
		"summary",
		"applicability",
		"priority",
		"constraints",
		"style_profile",
		"moves",
		"review_checklist",
	}, &aa)
	if err != nil {
		return unmarshalError("AgentMeta", err)
	}
	*a = AgentMeta(aa)
	a.Extensions = extensions
	if raw != nil {
		_, a.metaVersionSet = raw["meta_version"]
		_, a.prioritySet = raw["priority"]
	}
	return nil
}

func (a Applicability) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"use_when":   a.UseWhen,
		"avoid_when": a.AvoidWhen,
	}, a.Extensions)
	if err != nil {
		return nil, marshalError("Applicability", err)
	}
	return data, nil
}

func (a *Applicability) UnmarshalJSON(data []byte) error {
	type alias Applicability
	var aa alias
	extensions, _, err := decodeObject(data, []string{"use_when", "avoid_when"}, &aa)
	if err != nil {
		return unmarshalError("Applicability", err)
	}
	*a = Applicability(aa)
	a.Extensions = extensions
	return nil
}

func (c Constraints) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"must":   c.Must,
		"should": c.Should,
		"avoid":  c.Avoid,
	}, c.Extensions)
	if err != nil {
		return nil, marshalError("Constraints", err)
	}
	return data, nil
}

func (c *Constraints) UnmarshalJSON(data []byte) error {
	type alias Constraints
	var cc alias
	extensions, _, err := decodeObject(data, []string{"must", "should", "avoid"}, &cc)
	if err != nil {
		return unmarshalError("Constraints", err)
	}
	*c = Constraints(cc)
	c.Extensions = extensions
	return nil
}

func (s StyleProfile) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"tone":     s.Tone,
		"format":   s.Format,
		"evidence": s.Evidence,
	}, s.Extensions)
	if err != nil {
		return nil, marshalError("StyleProfile", err)
	}
	return data, nil
}

func (s *StyleProfile) UnmarshalJSON(data []byte) error {
	type alias StyleProfile
	var ss alias
	extensions, _, err := decodeObject(data, []string{"tone", "format", "evidence"}, &ss)
	if err != nil {
		return unmarshalError("StyleProfile", err)
	}
	*s = StyleProfile(ss)
	s.Extensions = extensions
	return nil
}

func (m Move) MarshalJSON() ([]byte, error) {
	data, err := marshalObject(map[string]any{
		"id":      m.ID,
		"goal":    m.Goal,
		"inputs":  m.Inputs,
		"outputs": m.Outputs,
	}, m.Extensions)
	if err != nil {
		return nil, marshalError("Move", err)
	}
	return data, nil
}

func (m *Move) UnmarshalJSON(data []byte) error {
	type alias Move
	var mm alias
	extensions, _, err := decodeObject(data, []string{"id", "goal", "inputs", "outputs"}, &mm)
	if err != nil {
		return unmarshalError("Move", err)
	}
	*m = Move(mm)
	m.Extensions = extensions
	return nil
}
