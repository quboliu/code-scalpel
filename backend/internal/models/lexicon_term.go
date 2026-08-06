package models

import (
	"time"

	"github.com/google/uuid"
)

const (
	LexiconScopeProject = "project"
	LexiconScopeModule  = "module"
	LexiconScopeFile    = "file"
)

const (
	LexiconEntryKindConcept = "concept"
	LexiconEntryKindSymbol  = "symbol"
)

const (
	LexiconCategoryConcept     = "concept"
	LexiconCategoryMethod      = "method"
	LexiconCategoryState       = "state"
	LexiconCategoryMethodology = "methodology"
	LexiconCategoryPattern     = "pattern"
)

type LexiconTerm struct {
	ID               uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID        uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:uq_lexicon_terms_stable,priority:1" json:"project_id"`
	Project          Project   `gorm:"foreignKey:ProjectID" json:"-"`
	AnalysisVersion  string    `gorm:"size:128;not null;index" json:"analysis_version"`
	EntryKind        string    `gorm:"size:16;not null;default:'concept';uniqueIndex:uq_lexicon_terms_stable,priority:2;index" json:"entry_kind"`
	Scope            string    `gorm:"size:16;not null;uniqueIndex:uq_lexicon_terms_stable,priority:3;index" json:"scope"`
	ScopeRef         string    `gorm:"size:512;not null;uniqueIndex:uq_lexicon_terms_stable,priority:4" json:"scope_ref"`
	Term             string    `gorm:"size:255;not null;uniqueIndex:uq_lexicon_terms_stable,priority:5;index" json:"term"`
	Category         string    `gorm:"size:32;not null;index" json:"category"`
	Definition       string    `gorm:"type:text;not null" json:"definition"`
	Usage            string    `gorm:"type:text;not null" json:"usage"`
	Aliases          string    `gorm:"type:jsonb;not null;default:'[]'" json:"aliases"`
	Domain           string    `gorm:"size:128;index" json:"domain,omitempty"`
	Evidence         string    `gorm:"type:jsonb;not null;default:'[]'" json:"evidence"`
	CandidateCount   int       `gorm:"not null;default:0" json:"candidate_count"`
	FirstSeenVersion string    `gorm:"size:128;not null" json:"first_seen_version"`
	LastSeenVersion  string    `gorm:"size:128;not null;index" json:"last_seen_version"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

func (LexiconTerm) TableName() string {
	return "lexicon_terms"
}
