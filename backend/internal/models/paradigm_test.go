package models

import (
	"errors"
	"reflect"
	"sync"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm/schema"
)

func TestParadigmTableNamesAndColumns(t *testing.T) {
	tests := []struct {
		model interface{}
		table string
		cols  []string
	}{
		{
			model: &Paradigm{},
			table: "paradigms",
			cols: []string{
				"id", "owner_id", "visibility", "target_kind", "origin", "title", "summary",
				"body_markdown", "engine", "applicability", "user_edited", "forked_from",
				"published_version_id", "source_meta", "created_at", "updated_at",
			},
		},
		{
			model: &ParadigmVersion{},
			table: "paradigm_versions",
			cols: []string{
				"id", "paradigm_id", "version_no", "body_markdown", "label", "created_by", "created_at",
			},
		},
		{
			model: &ParadigmAssetLink{},
			table: "paradigm_asset_links",
			cols: []string{
				"id", "paradigm_id", "asset_kind", "asset_id", "link_origin", "created_by", "created_at",
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.table, func(t *testing.T) {
			parsed := parseParadigmSchema(t, tt.model)
			if parsed.Table != tt.table {
				t.Fatalf("table = %q, want %q", parsed.Table, tt.table)
			}
			if !reflect.DeepEqual(parsed.DBNames, tt.cols) {
				t.Fatalf("columns = %v, want %v", parsed.DBNames, tt.cols)
			}
		})
	}
}

func TestParadigmAssetLinkIndexes(t *testing.T) {
	parsed := parseParadigmSchema(t, &ParadigmAssetLink{})
	indexes := parsed.ParseIndexes()
	if len(indexes) != 3 {
		t.Fatalf("indexes = %d, want exactly 3: %#v", len(indexes), indexes)
	}

	assertSchemaIndex(t, parsed, "uq_paradigm_asset_links_identity", "UNIQUE", []string{
		"paradigm_id", "asset_kind", "asset_id",
	})
	assertSchemaIndex(t, parsed, "idx_paradigm_asset_links_asset", "", []string{
		"asset_kind", "asset_id",
	})
	assertSchemaIndex(t, parsed, "idx_paradigm_asset_links_paradigm", "", []string{
		"paradigm_id",
	})
}

func TestParadigmEnumValues(t *testing.T) {
	tests := []struct {
		name    string
		valid   []interface{ Valid() bool }
		invalid interface{ Valid() bool }
	}{
		{
			name: "visibility",
			valid: []interface{ Valid() bool }{
				ParadigmVisibilityPrivate, ParadigmVisibilityPublic,
			},
			invalid: ParadigmVisibility("shared"),
		},
		{
			name: "target_kind",
			valid: []interface{ Valid() bool }{
				ParadigmTargetKindCodeset, ParadigmTargetKindDocument,
				ParadigmTargetKindDiagram, ParadigmTargetKindTable,
			},
			invalid: ParadigmTargetKind("skill"),
		},
		{
			name: "origin",
			valid: []interface{ Valid() bool }{
				ParadigmOriginSystem, ParadigmOriginUser, ParadigmOriginFusion,
			},
			invalid: ParadigmOrigin("fork"),
		},
		{
			name: "asset_kind",
			valid: []interface{ Valid() bool }{
				ParadigmAssetKindCodeset, ParadigmAssetKindDocument, ParadigmAssetKindDiagram,
			},
			invalid: ParadigmAssetKind("table"),
		},
		{
			name: "link_origin",
			valid: []interface{ Valid() bool }{
				ParadigmLinkOriginAuto, ParadigmLinkOriginManual, ParadigmLinkOriginFusionInherit,
			},
			invalid: ParadigmLinkOrigin("fork"),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for _, value := range tt.valid {
				if !value.Valid() {
					t.Fatalf("%v should be valid", value)
				}
			}
			if tt.invalid.Valid() {
				t.Fatalf("%v should be invalid", tt.invalid)
			}
		})
	}
}

func TestParadigmValidateEngineBoundary(t *testing.T) {
	valid := Paradigm{
		OwnerID:    uuid.New(),
		Visibility: ParadigmVisibilityPrivate,
		TargetKind: ParadigmTargetKindDocument,
		Origin:     ParadigmOriginUser,
	}
	if err := valid.Validate(); err != nil {
		t.Fatalf("valid non-diagram paradigm: %v", err)
	}

	blank := "  "
	diagram := valid
	diagram.TargetKind = ParadigmTargetKindDiagram
	diagram.Engine = &blank
	if err := diagram.Validate(); !errors.Is(err, ErrParadigmEngineRequired) {
		t.Fatalf("blank diagram engine err = %v, want ErrParadigmEngineRequired", err)
	}

	engine := "mermaid"
	diagram.Engine = &engine
	if err := diagram.Validate(); err != nil {
		t.Fatalf("valid diagram paradigm: %v", err)
	}

	nonDiagram := valid
	nonDiagram.Engine = &engine
	if err := nonDiagram.Validate(); !errors.Is(err, ErrParadigmEngineForbidden) {
		t.Fatalf("non-diagram engine err = %v, want ErrParadigmEngineForbidden", err)
	}
}

func TestParadigmValidateRejectsInvalidEnums(t *testing.T) {
	base := Paradigm{
		OwnerID:    uuid.New(),
		Visibility: ParadigmVisibilityPrivate,
		TargetKind: ParadigmTargetKindCodeset,
		Origin:     ParadigmOriginUser,
	}
	tests := []struct {
		name string
		edit func(*Paradigm)
		want error
	}{
		{name: "owner", edit: func(p *Paradigm) { p.OwnerID = uuid.Nil }, want: ErrParadigmOwnerRequired},
		{name: "visibility", edit: func(p *Paradigm) { p.Visibility = "shared" }, want: ErrParadigmVisibilityInvalid},
		{name: "target kind", edit: func(p *Paradigm) { p.TargetKind = "skill" }, want: ErrParadigmTargetKindInvalid},
		{name: "origin", edit: func(p *Paradigm) { p.Origin = "fork" }, want: ErrParadigmOriginInvalid},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := base
			tt.edit(&got)
			if err := got.Validate(); !errors.Is(err, tt.want) {
				t.Fatalf("Validate err = %v, want %v", err, tt.want)
			}
		})
	}
}

func TestParadigmAssetLinkValidateRejectsInvalidEnums(t *testing.T) {
	link := ParadigmAssetLink{
		AssetKind:  ParadigmAssetKindCodeset,
		LinkOrigin: ParadigmLinkOriginManual,
	}
	if err := link.Validate(); err != nil {
		t.Fatalf("valid link: %v", err)
	}

	link.AssetKind = "table"
	if err := link.Validate(); !errors.Is(err, ErrParadigmAssetKindInvalid) {
		t.Fatalf("invalid asset kind err = %v, want ErrParadigmAssetKindInvalid", err)
	}

	link.AssetKind = ParadigmAssetKindCodeset
	link.LinkOrigin = "fork"
	if err := link.Validate(); !errors.Is(err, ErrParadigmLinkOriginInvalid) {
		t.Fatalf("invalid link origin err = %v, want ErrParadigmLinkOriginInvalid", err)
	}
}

func parseParadigmSchema(t *testing.T, model interface{}) *schema.Schema {
	t.Helper()
	parsed, err := schema.Parse(model, &sync.Map{}, schema.NamingStrategy{})
	if err != nil {
		t.Fatalf("parse schema: %v", err)
	}
	return parsed
}

func assertSchemaIndex(t *testing.T, parsed *schema.Schema, name, class string, wantFields []string) {
	t.Helper()
	index := parsed.LookIndex(name)
	if index == nil {
		t.Fatalf("index %q missing", name)
	}
	if index.Class != class {
		t.Fatalf("index %q class = %q, want %q", name, index.Class, class)
	}
	fields := make([]string, 0, len(index.Fields))
	for _, field := range index.Fields {
		fields = append(fields, field.DBName)
	}
	if !reflect.DeepEqual(fields, wantFields) {
		t.Fatalf("index %q fields = %v, want %v", name, fields, wantFields)
	}
}
