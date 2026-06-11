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

type LexiconTerm struct {
	ID               uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID        uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:uq_lexicon_terms_stable,priority:1" json:"project_id"`
	Project          Project   `gorm:"foreignKey:ProjectID" json:"-"`
	AnalysisVersion  string    `gorm:"size:128;not null;index" json:"analysis_version"`
	Scope            string    `gorm:"size:16;not null;uniqueIndex:uq_lexicon_terms_stable,priority:2;index" json:"scope"`
	ScopeRef         string    `gorm:"size:512;not null;uniqueIndex:uq_lexicon_terms_stable,priority:3" json:"scope_ref"`
	Term             string    `gorm:"size:255;not null;uniqueIndex:uq_lexicon_terms_stable,priority:4;index" json:"term"`
	Definition       string    `gorm:"type:text;not null" json:"definition"`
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
