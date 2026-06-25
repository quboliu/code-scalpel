package doccreation

import (
	"encoding/json"
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type docCreationProposalFixture struct {
	UserID         uuid.UUID
	DocumentID     uuid.UUID
	BaseRevisionID uuid.UUID
	ProposalID     uuid.UUID
}

func seedDocCreationProposalFixture(t *testing.T, db *gorm.DB, baseMarkdown, patchJSON, previewMarkdown string) docCreationProposalFixture {
	t.Helper()
	userID := uuid.New()
	collectionID := uuid.New()
	docID := uuid.New()
	baseRevisionID := uuid.New()
	proposalID := uuid.New()

	collection := models.DocumentCollection{
		ID:      collectionID,
		OwnerID: userID,
		Name:    "创作草稿",
		Slug:    CreationDraftsCollectionSlug,
	}
	doc := models.Document{
		ID:                docID,
		CollectionID:      collectionID,
		OwnerID:           userID,
		Visibility:        models.DocumentVisibilityPrivate,
		Title:             "结构化 Patch 文档",
		Tags:              "[]",
		Content:           "{}",
		Markdown:          baseMarkdown,
		Attachments:       "{}",
		CurrentRevisionID: &baseRevisionID,
		CreatedBy:         userID,
	}
	baseRevision := models.DocumentRevision{
		ID:               baseRevisionID,
		DocumentID:       docID,
		MarkdownSnapshot: baseMarkdown,
		ContentSnapshot:  "{}",
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeInitial,
		ApplyMode:        models.DocumentApplyModeConfirm,
		CreatedBy:        userID,
	}
	proposal := models.DocumentChangeProposal{
		ID:              proposalID,
		DocumentID:      docID,
		BaseRevisionID:  &baseRevisionID,
		Status:          models.DocumentProposalStatusPending,
		OperationType:   models.DocumentProposalOpReplaceDocument,
		PatchJSON:       patchJSON,
		PreviewMarkdown: previewMarkdown,
		Summary:         "结构化 patch 测试",
		EvidenceRefs:    "[]",
		CreatedBy:       userID,
	}
	for _, record := range []any{&collection, &doc, &baseRevision, &proposal} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create fixture %T: %v", record, err)
		}
	}
	return docCreationProposalFixture{
		UserID:         userID,
		DocumentID:     docID,
		BaseRevisionID: baseRevisionID,
		ProposalID:     proposalID,
	}
}

func stringPtr(value string) *string {
	return &value
}

func TestNormalizeTagsTrimsAndDedupes(t *testing.T) {
	got := normalizeTags([]string{" arch ", "", "doc", "arch", " doc "})

	var tags []string
	if err := json.Unmarshal([]byte(got), &tags); err != nil {
		t.Fatalf("normalizeTags returned invalid JSON: %v", err)
	}

	want := []string{"arch", "doc"}
	if len(tags) != len(want) {
		t.Fatalf("got %v want %v", tags, want)
	}
	for i := range want {
		if tags[i] != want[i] {
			t.Fatalf("got %v want %v", tags, want)
		}
	}
}

func TestSameUUIDPointer(t *testing.T) {
	left := uuid.New()
	right := left
	other := uuid.New()

	if !sameUUIDPointer(nil, nil) {
		t.Fatal("nil pointers should match")
	}
	if !sameUUIDPointer(&left, &right) {
		t.Fatal("same UUID values should match")
	}
	if sameUUIDPointer(&left, &other) {
		t.Fatal("different UUID values should not match")
	}
	if sameUUIDPointer(&left, nil) {
		t.Fatal("one nil pointer should not match")
	}
}

func newDocCreationTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("doccreation_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	for _, stmt := range []string{
		`CREATE TABLE users (
			id text primary key,
			email text,
			password_hash text,
			display_name text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE projects (
			id text primary key,
			owner_id text not null,
			name text not null,
			description text,
			visibility text not null,
			source_type text not null,
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)`,
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			name text not null,
			slug text not null,
			icon text,
			description text,
			sort_order integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_templates (
			id text primary key,
			slug text not null,
			name text not null,
			description text,
			category text,
			tags text not null,
			visibility text not null,
			owner_id text,
			scope_project_id text,
			default_version_id text,
			published_version_id text,
			forked_from_id text,
			status text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_template_versions (
			id text primary key,
			template_id text not null,
			version_no integer not null,
			body_markdown text not null,
			schema_version integer not null default 0,
			paradigm_json text not null default '{}',
			variables_schema text not null,
			diagram_slots text not null,
			sample_context text not null,
			status text not null,
			created_by text,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			description text,
			thumbnail text,
			thumbnail_status text not null,
			author text,
			source_kind text not null,
			visibility text not null default 'private',
			summary text,
			slug text,
			status text not null,
			owner_id text,
			category_id text,
			latest_version_no integer not null,
			published_version_id text,
			forked_from_id text,
			bound_diagram_template_version_id text,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			owner_id text not null,
			visibility text not null,
			parent_id text,
			title text not null,
			icon text,
			tags text not null,
			content text not null,
			markdown text,
			framework text,
			attachments text not null,
			bound_template_version_id text,
			current_revision_id text,
			published_revision_id text,
			forked_from_id text,
			forked_from_version_id text,
			source_space_item_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_by text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_revisions (
			id text primary key,
			document_id text not null,
			parent_revision_id text,
			markdown_snapshot text,
			content_snapshot text not null,
			patch_json text not null,
			session_id text,
			proposal_id text,
			document_template_version_id text,
			source_project_ids text not null,
			diagram_usages text not null,
			change_kind text not null,
			apply_mode text not null,
			summary text,
			created_by text not null,
			created_at datetime
		)`,
		`CREATE TABLE doc_creation_plans (
			id text primary key,
			user_id text not null,
			target_document_id text,
			status text not null,
			goal text not null,
			output_language text not null,
			source_project_ids text not null,
			document_template_version_id text,
			apply_mode text not null,
			web_policy text not null,
			operation_intent text not null,
			plan_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE doc_creation_presets (
			id text primary key,
			user_id text not null,
			name text not null,
			description text,
			goal text not null,
			output_language text not null,
			source_project_ids text not null,
			document_template_version_id text,
			apply_mode text not null,
			web_policy text not null,
			operation_intent text not null,
			plan_json text not null,
			tags text not null,
			last_used_at datetime,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE doc_web_search_runs (
			id text primary key,
			user_id text not null,
			plan_id text not null,
			dlp_scan_run_id text,
			provider text not null,
			query text not null,
			redacted_query text not null,
			status text not null,
			results_count integer not null,
			snapshots_count integer not null,
			error_message text,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE doc_web_snapshots (
			id text primary key,
			user_id text not null,
			plan_id text not null,
			search_run_id text,
			url text not null,
			final_url text,
			title text,
			snippet text,
			status text not null,
			http_status integer not null,
			content_type text,
			content_sha256 text,
			excerpt text,
			snapshot_text text,
			error_message text,
			fetched_at datetime,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_collaborators (
			id text primary key,
			document_id text not null,
			user_id text not null,
			role text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_comment_threads (
			id text primary key,
			document_id text not null,
			revision_id text,
			anchor_type text not null,
			anchor_json text not null,
			status text not null,
			created_by text not null,
			resolved_by text,
			resolved_at datetime,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_comments (
			id text primary key,
			thread_id text not null,
			document_id text not null,
			parent_comment_id text,
			body text not null,
			created_by text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE agent_sessions (
			id text primary key,
			project_id text,
			user_id text not null,
			task_type text not null,
			strategy text,
			input text,
			status text not null,
			result text,
			error_msg text,
			step_count integer,
			total_duration_ms integer,
			total_tool_calls integer,
			total_tool_errors integer,
			total_prompt_tokens integer,
			total_completion_tokens integer,
			parent_session_id text,
			relay_chain_id text,
			relay_sequence integer,
			progress_summary text,
			skill_id text,
			artifact_id text,
			output_format text,
			source_job_id text,
			output_language text,
			created_at datetime,
			completed_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE agent_steps (
			id text primary key,
			session_id text not null,
			step_number integer not null,
			step_type text not null,
			tool_name text,
			tool_input text,
			tool_output text,
			reasoning text,
			duration_ms integer,
			prompt_tokens integer,
			completion_tokens integer,
			status text,
			created_at datetime
		)`,
		`CREATE TABLE agent_trace_events (
			id text primary key,
			session_id text,
			user_id text not null,
			proposal_id text,
			document_id text,
			plan_id text,
			sequence_no integer not null,
			event_type text not null,
			namespace text not null,
			name text not null,
			status text not null,
			tool_name text,
			input_json text not null,
			output_json text not null,
			evidence_refs text not null,
			metadata_json text not null,
			started_at datetime,
			completed_at datetime,
			duration_ms integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE agent_trace_edges (
			id text primary key,
			session_id text,
			user_id text not null,
			proposal_id text,
			source_event_id text not null,
			target_event_id text not null,
			edge_type text not null,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE dlp_scan_runs (
			id text primary key,
			user_id text not null,
			document_id text,
			revision_id text,
			proposal_id text,
			plan_id text,
			scope text not null,
			mode text not null,
			status text not null,
			input_hash text not null,
			redacted_hash text,
			findings_count integer not null,
			high_count integer not null,
			medium_count integer not null,
			low_count integer not null,
			policy_json text not null,
			metadata_json text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE dlp_findings (
			id text primary key,
			scan_run_id text not null,
			user_id text not null,
			finding_type text not null,
			detector text not null,
			severity text not null,
			label text not null,
			start_offset integer not null,
			end_offset integer not null,
			line_number integer not null,
			replacement text not null,
			redacted_preview text,
			evidence_hash text not null,
			metadata_json text not null,
			created_at datetime
		)`,
		`CREATE TABLE document_change_proposals (
			id text primary key,
			document_id text not null,
			base_revision_id text,
			session_id text,
			plan_id text,
			status text not null,
			operation_type text not null,
			patch_json text not null,
			preview_markdown text,
			summary text,
			evidence_refs text not null,
			created_by text not null,
			applied_revision_id text,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}
