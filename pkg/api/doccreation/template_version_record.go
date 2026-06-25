package doccreation

import (
	"time"

	"github.com/google/uuid"
)

type templateVersionRecord struct {
	ID              uuid.UUID
	TemplateID      uuid.UUID
	TemplateSlug    string
	TemplateName    string
	VersionNo       int
	BodyMarkdown    string
	SchemaVersion   int
	ParadigmJSON    string
	VariablesSchema string
	DiagramSlots    string
	SampleContext   string
	Status          string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}
