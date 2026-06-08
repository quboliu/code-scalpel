package composerctx

import "github.com/google/uuid"

const (
	RefKindCodeset         = "codeset"
	RefKindDiagramSet      = "diagram_set"
	RefKindDocument        = "document"
	RefKindWritingParadigm = "writing_paradigm"
	RefKindDiagramParadigm = "diagram_paradigm"
	RefKindSymbol          = "symbol"
	RefKindFile            = "file"
)

const (
	DefaultPerItemCharBudget = 6000
	DefaultTotalCharBudget   = 16000
)

const (
	DropReasonDBUnavailable        = "db_unavailable"
	DropReasonInvalidID            = "invalid_id"
	DropReasonNotFoundOrNotVisible = "not_found_or_not_visible"
	DropReasonUnsupportedKind      = "unsupported_kind"
	DropReasonBudgetExhausted      = "budget_exhausted"
)

// Reference is the structured @ payload emitted by the shared Composer.
type Reference struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Label string `json:"label,omitempty"`
}

// CommandInvocation is the structured / command payload armed for one turn.
type CommandInvocation struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

// Result is the Composer Context Resolution Module Interface.
//
// Callers should render this into their own surface shape: agent query text,
// draw prompt text + inspector events, or Doc Workbench Plan fields.
type Result struct {
	InlineBlocks      []InlineBlock
	Handles           []HandleReference
	PlanEffects       PlanEffects
	Command           *CommandResult
	DroppedReferences []DroppedReference
	Budget            BudgetMetadata
}

type InlineBlock struct {
	Kind          string
	ID            string
	InputID       string
	Title         string
	Body          string
	Truncated     bool
	Omitted       bool
	OmitReason    string
	OriginalRunes int
	IncludedRunes int
}

type HandleReference struct {
	Kind    string
	ID      string
	InputID string
	Title   string
	Name    string
	Value   string
}

type PlanEffects struct {
	SourceProjectIDs          []string
	DiagramSetIDs             []string
	DocumentTemplateVersionID string
}

type CommandResult struct {
	SkillSlug string
	Prompt    string
}

type DroppedReference struct {
	Kind   string
	ID     string
	Label  string
	Reason string
}

type BudgetMetadata struct {
	PerItemCharBudget int
	TotalCharBudget   int
	UsedRunes         int
	Exhausted         bool
}

type projectRef struct {
	ID    uuid.UUID
	Title string
}

type inlineRef struct {
	ID    uuid.UUID
	Title string
	Body  string
}
