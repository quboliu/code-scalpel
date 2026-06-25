package doccreation

import (
	"encoding/json"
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

func rawOrDefault(value, fallback string) json.RawMessage {
	if value == "" {
		value = fallback
	}
	return json.RawMessage(value)
}

func uuidString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func formatTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format("2006-01-02T15:04:05Z")
}

func timeString(t *time.Time) *string {
	if t == nil || t.IsZero() {
		return nil
	}
	value := formatTime(*t)
	return &value
}
