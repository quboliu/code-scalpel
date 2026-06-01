package paradigm

import "encoding/json"

const (
	SchemaVersionLegacyMarkdown = 0
	SchemaVersionParadigmDoc    = 1
)

const (
	AxisReasoningPattern  = "reasoning_pattern"
	AxisStructureParadigm = "structure_paradigm"
	AxisFormatRules       = "format_rules"
	AxisOutline           = "outline"
)

var defaultPriority = []string{
	AxisReasoningPattern,
	AxisStructureParadigm,
	AxisFormatRules,
	AxisOutline,
}

// ParadigmDoc is the typed schema_version=1 representation of paradigm_json.
// Extensions preserve unknown JSON members so future schema additions can
// round-trip through current readers without data loss.
type ParadigmDoc struct {
	Guidance          string            `json:"guidance"`
	StructureParadigm StructureParadigm `json:"structure_paradigm"`
	FormatRules       FormatRules       `json:"format_rules"`
	ReasoningPattern  ReasoningPattern  `json:"reasoning_pattern"`
	Outline           *Outline          `json:"outline,omitempty"`
	AgentMeta         AgentMeta         `json:"agent_meta"`
	Extensions        ExtensionFields   `json:"-"`
}

type StructureParadigm struct {
	Summary      string          `json:"summary"`
	Progression  []string        `json:"progression"`
	SectionRoles []SectionRole   `json:"section_roles"`
	Extensions   ExtensionFields `json:"-"`
}

type SectionRole struct {
	Title       string          `json:"title"`
	Purpose     string          `json:"purpose"`
	MustInclude []string        `json:"must_include"`
	Avoid       []string        `json:"avoid"`
	Extensions  ExtensionFields `json:"-"`
}

type FormatRules struct {
	Summary        string          `json:"summary"`
	Tone           []string        `json:"tone"`
	HeadingStyle   string          `json:"heading_style"`
	ParagraphStyle string          `json:"paragraph_style"`
	ListsTables    string          `json:"lists_tables"`
	Must           []string        `json:"must"`
	Avoid          []string        `json:"avoid"`
	Extensions     ExtensionFields `json:"-"`
}

type ReasoningPattern struct {
	Summary                 string          `json:"summary"`
	ClaimFlow               []string        `json:"claim_flow"`
	EvidencePolicy          []string        `json:"evidence_policy"`
	TradeoffStyle           string          `json:"tradeoff_style"`
	CounterargumentHandling string          `json:"counterargument_handling"`
	Extensions              ExtensionFields `json:"-"`
}

type Outline struct {
	Enabled    bool             `json:"enabled"`
	Sections   []OutlineSection `json:"sections"`
	Extensions ExtensionFields  `json:"-"`
}

type OutlineSection struct {
	Level       int             `json:"level"`
	Title       string          `json:"title"`
	Purpose     string          `json:"purpose"`
	Required    bool            `json:"required"`
	Extensions  ExtensionFields `json:"-"`
	requiredSet bool
}

type AgentMeta struct {
	MetaVersion     int             `json:"meta_version"`
	Summary         string          `json:"summary"`
	Applicability   Applicability   `json:"applicability"`
	Priority        []string        `json:"priority"`
	Constraints     Constraints     `json:"constraints"`
	StyleProfile    StyleProfile    `json:"style_profile"`
	Moves           []Move          `json:"moves,omitempty"`
	ReviewChecklist []string        `json:"review_checklist,omitempty"`
	Extensions      ExtensionFields `json:"-"`
	metaVersionSet  bool
	prioritySet     bool
}

type Applicability struct {
	UseWhen    []string        `json:"use_when"`
	AvoidWhen  []string        `json:"avoid_when"`
	Extensions ExtensionFields `json:"-"`
}

type Constraints struct {
	Must       []string        `json:"must"`
	Should     []string        `json:"should"`
	Avoid      []string        `json:"avoid"`
	Extensions ExtensionFields `json:"-"`
}

type StyleProfile struct {
	Tone       []string        `json:"tone"`
	Format     []string        `json:"format"`
	Evidence   []string        `json:"evidence"`
	Extensions ExtensionFields `json:"-"`
}

type Move struct {
	ID         string          `json:"id"`
	Goal       string          `json:"goal"`
	Inputs     []string        `json:"inputs"`
	Outputs    []string        `json:"outputs"`
	Extensions ExtensionFields `json:"-"`
}

// ExtensionFields stores JSON object members unknown to the current struct.
type ExtensionFields map[string]json.RawMessage

func DefaultPriority() []string {
	return append([]string(nil), defaultPriority...)
}
