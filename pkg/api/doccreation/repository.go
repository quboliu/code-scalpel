package doccreation

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// BoundParadigmDocumentRow is a raw projection row from
// Repository.ListDocumentsBoundToVersions, before the service adapts it into
// the BoundParadigmDocumentResponse DTO.
type BoundParadigmDocumentRow struct {
	ID                     uuid.UUID
	Title                  string
	BoundTemplateVersionID uuid.UUID
	VersionNo              int
}

// Repository abstracts the persistence operations Service needs for Workbench
// Doc creation: drafts/documents, revisions, plans, presets, proposals,
// writing paradigms (document templates), comments, collaborators, DLP scan
// runs, agent trace graphs and web search runs. It isolates GORM (table
// names, scopes, raw SQL, transactions) behind an interface so Service can be
// reasoned about and tested without a live database.
//
// Errors are passed through unwrapped from the underlying store — callers
// still match not-found conditions via errors.Is(err, gorm.ErrRecordNotFound).
//
// Every method takes ctx as its first parameter for consistency with sibling
// seamed repositories (job/label/project/generation/workspace/studio/
// doccollection/diagramset). This package's Service methods never call
// .WithContext on the underlying *gorm.DB (grep-verified), so call sites in
// Service pass context.Background() — this reproduces the exact pre-seam
// behavior instead of silently starting to honor request cancellation/
// deadlines that GORM never observed before.
type Repository interface {
	// WithinTx runs fn against a Repository bound to a single database
	// transaction: fn's writes commit only if it returns nil, and roll back
	// otherwise. Used by every Service flow that previously opened
	// s.db.Transaction(...) directly (draft/revision writes, plan
	// generation, proposal apply, DLP redaction, template distillation,
	// web search, etc).
	WithinTx(ctx context.Context, fn func(tx Repository) error) error

	// --- Documents ---

	// FindOwnedDocument loads the document identified by documentID scoped
	// to userID.
	FindOwnedDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error)

	// FindReadableDocument loads a document visible to userID either as
	// owner or as a collaborator (any role).
	FindReadableDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error)

	// FindDocumentCollaboratorRole returns userID's collaborator role on
	// documentID, or "" when no collaborator row exists.
	FindDocumentCollaboratorRole(ctx context.Context, documentID, userID uuid.UUID) (string, error)

	// FindDocumentByID loads a document by primary key without an
	// ownership scope (used to reload after a prior owner-scoped write
	// already validated ownership).
	FindDocumentByID(ctx context.Context, documentID uuid.UUID) (*models.Document, error)

	// FindDocumentTitleAndMarkdown loads only id/title/markdown for
	// documentID (used by the async summary writer's staleness recheck).
	FindDocumentTitleAndMarkdown(ctx context.Context, documentID uuid.UUID) (*models.Document, error)

	// CreateDocument persists a new document, populating generated fields
	// (id, timestamps) on the passed struct.
	CreateDocument(ctx context.Context, doc *models.Document) error

	// UpdateDocumentFields applies a partial column update to the document
	// with the given ID.
	UpdateDocumentFields(ctx context.Context, documentID uuid.UUID, updates map[string]any) error

	// PatchDocumentAttachments merges patchJSON into documents.attachments
	// using a jsonb `||` merge so concurrent writers touching different
	// attachment keys do not clobber each other (ADR 0010).
	PatchDocumentAttachments(ctx context.Context, documentID uuid.UUID, patchJSON string) error

	// ListOwnedOrSharedDrafts returns userID's non-archived documents in
	// collectionID plus documents shared with userID through
	// document_collaborators, pinned first.
	ListOwnedOrSharedDrafts(ctx context.Context, collectionID, userID uuid.UUID) ([]models.Document, error)

	// CountSourceDocuments counts userID's non-archived owned-or-shared
	// documents (the base pool exposed as "source documents").
	CountSourceDocuments(ctx context.Context, userID uuid.UUID) (int64, error)

	// ListSourceDocumentsRaw returns up to limit of userID's non-archived
	// owned-or-shared documents, pinned/most-recent first.
	ListSourceDocumentsRaw(ctx context.Context, userID uuid.UUID, limit int) ([]models.Document, error)

	// --- Draft collection ---

	// FindCollectionBySlug loads the collection owned by userID with the
	// given slug.
	FindCollectionBySlug(ctx context.Context, userID uuid.UUID, slug string) (*models.DocumentCollection, error)

	// CreateCollection persists a new collection, populating generated
	// fields (id, timestamps) on the passed struct.
	CreateCollection(ctx context.Context, collection *models.DocumentCollection) error

	// --- Revisions ---

	// CreateRevision persists a new document revision.
	CreateRevision(ctx context.Context, revision *models.DocumentRevision) error

	// FindRevisionInDocument loads a revision scoped to a specific
	// document (used to validate a caller-supplied revision id belongs to
	// the document being operated on).
	FindRevisionInDocument(ctx context.Context, revisionID, documentID uuid.UUID) (*models.DocumentRevision, error)

	// FindRevisionByID loads a single document revision by primary key,
	// with no document scope.
	FindRevisionByID(ctx context.Context, revisionID uuid.UUID) (*models.DocumentRevision, error)

	// ListRevisionsByDocument lists every revision of documentID, newest
	// first.
	ListRevisionsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentRevision, error)

	// --- Plans ---

	// CreatePlan persists a new doc-creation plan.
	CreatePlan(ctx context.Context, plan *models.DocCreationPlan) error

	// FindOwnedPlan loads the plan identified by planID scoped to userID.
	FindOwnedPlan(ctx context.Context, planID, userID uuid.UUID) (*models.DocCreationPlan, error)

	// FindOwnedPlanForUpdate loads and locks the owned plan inside the
	// caller's transaction so generation cannot race a concurrent edit.
	FindOwnedPlanForUpdate(ctx context.Context, planID, userID uuid.UUID) (*models.DocCreationPlan, error)

	// FindPlanByID loads a plan by primary key without an ownership scope
	// (used to reload after a prior owner-scoped write already validated
	// ownership).
	FindPlanByID(ctx context.Context, planID uuid.UUID) (*models.DocCreationPlan, error)

	// UpdatePlanFields applies a partial column update to the plan with
	// the given ID.
	UpdatePlanFields(ctx context.Context, planID uuid.UUID, updates map[string]any) error

	// --- Presets ---

	// ListPresetsByUser lists userID's presets, most recently updated
	// first.
	ListPresetsByUser(ctx context.Context, userID uuid.UUID) ([]models.DocCreationPreset, error)

	// CountPresetsByName counts userID's presets with the given name
	// (used by the uniqueness guard on creation).
	CountPresetsByName(ctx context.Context, userID uuid.UUID, name string) (int64, error)

	// CreatePreset persists a new preset.
	CreatePreset(ctx context.Context, preset *models.DocCreationPreset) error

	// FindOwnedPreset loads the preset identified by presetID scoped to
	// userID.
	FindOwnedPreset(ctx context.Context, presetID, userID uuid.UUID) (*models.DocCreationPreset, error)

	// UpdatePresetFields applies a partial column update to the preset
	// with the given ID.
	UpdatePresetFields(ctx context.Context, presetID uuid.UUID, updates map[string]any) error

	// DeletePresetByID deletes the preset with the given ID.
	DeletePresetByID(ctx context.Context, presetID uuid.UUID) error

	// --- Writing paradigms (document templates) ---

	// CountVisibleTemplates counts non-archived templates visible to
	// userID (owned or published-public).
	CountVisibleTemplates(ctx context.Context, userID uuid.UUID) (int64, error)

	// ListVisibleTemplates lists non-archived templates visible to userID,
	// ordered by visibility/category/name.
	ListVisibleTemplates(ctx context.Context, userID uuid.UUID) ([]models.DocumentTemplate, error)

	// FindVisibleTemplate loads a non-archived template visible to userID.
	FindVisibleTemplate(ctx context.Context, templateID, userID uuid.UUID) (*models.DocumentTemplate, error)

	// FindTemplateForMutation loads an active template visible to userID,
	// without the owner/mutate check (callers apply assets.CanMutate
	// themselves so system-owned templates stay read-only).
	FindTemplateForMutation(ctx context.Context, templateID, userID uuid.UUID) (*models.DocumentTemplate, error)

	// ListTemplateVersionsByTemplate lists every version of templateID,
	// newest version_no first.
	ListTemplateVersionsByTemplate(ctx context.Context, templateID uuid.UUID) ([]models.DocumentTemplateVersion, error)

	// CountActiveTemplateVersionsByTemplate counts templateID's active
	// versions (used for the paradigm list item's versions_count).
	CountActiveTemplateVersionsByTemplate(ctx context.Context, templateID uuid.UUID) (int64, error)

	// FindActiveTemplateVersionByID loads a specific active version
	// scoped to templateID (used for both default_version_id and
	// published_version_id lookups).
	FindActiveTemplateVersionByID(ctx context.Context, versionID, templateID uuid.UUID) (*models.DocumentTemplateVersion, error)

	// CountActiveTemplateVersion counts active versions matching versionID
	// scoped to templateID (0 or 1; used to validate a caller-supplied
	// default-version candidate without loading the full row).
	CountActiveTemplateVersion(ctx context.Context, versionID, templateID uuid.UUID) (int64, error)

	// FindLatestActiveTemplateVersion loads templateID's active version
	// with the highest version_no (fallback when default_version_id is
	// unset or stale).
	FindLatestActiveTemplateVersion(ctx context.Context, templateID uuid.UUID) (*models.DocumentTemplateVersion, error)

	// MaxTemplateVersionNo returns the highest version_no recorded for
	// templateID (0 when it has no versions yet).
	MaxTemplateVersionNo(ctx context.Context, templateID uuid.UUID) (int, error)

	// CreateTemplate persists a new document template.
	CreateTemplate(ctx context.Context, template *models.DocumentTemplate) error

	// CreateTemplateVersion persists a new document template version.
	CreateTemplateVersion(ctx context.Context, version *models.DocumentTemplateVersion) error

	// UpdateTemplateFields applies a partial column update to the
	// template with the given ID.
	UpdateTemplateFields(ctx context.Context, templateID uuid.UUID, updates map[string]any) error

	// CountTemplatesBySlug counts templates with the given slug, across
	// all owners (used by the global unique-slug resolver).
	CountTemplatesBySlug(ctx context.Context, slug string) (int64, error)

	// CountDocumentsBoundToVersions counts userID's own documents whose
	// bound_template_version_id is one of versionIDs.
	CountDocumentsBoundToVersions(ctx context.Context, versionIDs []uuid.UUID, userID uuid.UUID) (int64, error)

	// ListDocumentsBoundToVersions lists userID's own documents whose
	// bound_template_version_id is one of versionIDs.
	ListDocumentsBoundToVersions(ctx context.Context, versionIDs []uuid.UUID, userID uuid.UUID) ([]BoundParadigmDocumentRow, error)

	// CountBoundParadigmDocuments counts userID's own documents bound to
	// any version of templateID.
	CountBoundParadigmDocuments(ctx context.Context, templateID, userID uuid.UUID) (int64, error)

	// FindTemplateVersionRecord loads a flattened
	// template+version projection visible to userID. Returns a zero-value
	// record with a nil.UUID ID (not an error) when nothing matches, so
	// callers can distinguish "no row" from a real DB error.
	FindTemplateVersionRecord(ctx context.Context, versionID, userID uuid.UUID) (*templateVersionRecord, error)

	// ListActiveTemplateVersionRecords lists active template versions
	// visible to userID, optionally filtered by a case-insensitive name
	// substring match.
	ListActiveTemplateVersionRecords(ctx context.Context, userID uuid.UUID, query string) ([]templateVersionRecord, error)

	// PublishTemplate snapshots templateID's default version and points
	// published_version_id at it, scoped to userID (assets.PublishPointer).
	PublishTemplate(ctx context.Context, userID, templateID uuid.UUID) error

	// UnpublishTemplate clears templateID's published_version_id, scoped
	// to userID (assets.UnpublishPointer).
	UnpublishTemplate(ctx context.Context, userID, templateID uuid.UUID) error

	// --- Comments ---

	// ListCommentThreadsByDocument lists comment threads on documentID.
	ListCommentThreadsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentCommentThread, error)

	// ListCommentsByThreadIDs lists comments across the given threads,
	// oldest first.
	ListCommentsByThreadIDs(ctx context.Context, threadIDs []uuid.UUID) ([]models.DocumentComment, error)

	// ListCommentsByThread lists comments on a single thread, oldest
	// first.
	ListCommentsByThread(ctx context.Context, threadID uuid.UUID) ([]models.DocumentComment, error)

	// CreateCommentThread persists a new comment thread.
	CreateCommentThread(ctx context.Context, thread *models.DocumentCommentThread) error

	// CreateComment persists a new comment.
	CreateComment(ctx context.Context, comment *models.DocumentComment) error

	// FindCommentThreadByID loads a comment thread by primary key.
	FindCommentThreadByID(ctx context.Context, threadID uuid.UUID) (*models.DocumentCommentThread, error)

	// UpdateCommentThreadFields applies a partial column update to the
	// comment thread with the given ID.
	UpdateCommentThreadFields(ctx context.Context, threadID uuid.UUID, updates map[string]any) error

	// --- Collaborators ---

	// ListCollaboratorsByDocument lists documentID's collaborators, oldest
	// first.
	ListCollaboratorsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentCollaborator, error)

	// FindUserByID loads a platform user by primary key (used to validate
	// a collaborator invite target).
	FindUserByID(ctx context.Context, userID uuid.UUID) (*models.User, error)

	// UpsertCollaborator creates or updates the collaborator row for
	// (documentID, collaboratorUserID), setting its role.
	UpsertCollaborator(ctx context.Context, documentID, collaboratorUserID uuid.UUID, role string) (*models.DocumentCollaborator, error)

	// DeleteCollaborator removes the collaborator row for (documentID,
	// collaboratorUserID).
	DeleteCollaborator(ctx context.Context, documentID, collaboratorUserID uuid.UUID) error

	// --- Proposals ---

	// ListProposalsByDocument lists change proposals for documentID,
	// newest first.
	ListProposalsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentChangeProposal, error)

	// FindOwnedProposal loads the proposal identified by proposalID scoped
	// to userID via the owning document's owner_id.
	FindOwnedProposal(ctx context.Context, proposalID, userID uuid.UUID) (*models.DocumentChangeProposal, error)

	// CreateProposal persists a new document change proposal.
	CreateProposal(ctx context.Context, proposal *models.DocumentChangeProposal) error

	// UpdateProposalFields applies a partial column update to the
	// proposal with the given ID.
	UpdateProposalFields(ctx context.Context, proposalID uuid.UUID, updates map[string]any) error

	// --- Cross-domain references ---

	// CountVisibleDiagramSet counts diagram sets matching diagramSetID
	// that are visible to userID (0 or 1).
	CountVisibleDiagramSet(ctx context.Context, diagramSetID, userID uuid.UUID) (int64, error)

	// FindVisibleDiagramSetSummary loads the id/name/engine/source/
	// source_kind/latest_version_no projection of a diagram set visible
	// to userID.
	FindVisibleDiagramSetSummary(ctx context.Context, diagramSetID, userID uuid.UUID) (*models.DiagramSet, error)

	// CountVisibleProject counts projects matching projectID that are
	// visible to userID (0 or 1).
	CountVisibleProject(ctx context.Context, projectID, userID uuid.UUID) (int64, error)

	// ListOwnedOrPublicProjects lists userID's own projects, or (when
	// includePublic) every publicly visible project, newest first.
	ListOwnedOrPublicProjects(ctx context.Context, userID uuid.UUID, includePublic bool) ([]models.Project, error)

	// --- DLP ---

	// CreateDLPScanRun persists a new DLP scan run.
	CreateDLPScanRun(ctx context.Context, run *models.DLPScanRun) error

	// CreateDLPFinding persists a new DLP finding.
	CreateDLPFinding(ctx context.Context, finding *models.DLPFinding) error

	// --- Agent trace ---

	// FindAgentSessionForUser loads an agent session scoped to userID.
	FindAgentSessionForUser(ctx context.Context, sessionID, userID uuid.UUID) (*models.AgentSession, error)

	// ListAgentStepsBySession lists a session's legacy ordered steps.
	ListAgentStepsBySession(ctx context.Context, sessionID uuid.UUID) ([]models.AgentStep, error)

	// CountTraceEventsByProposal counts persisted trace events for
	// proposalID (used to skip re-synthesizing an already-persisted
	// graph).
	CountTraceEventsByProposal(ctx context.Context, proposalID uuid.UUID) (int64, error)

	// ListTraceEventsByProposal lists persisted trace events for userID's
	// proposalID, optionally also matching sessionID, oldest first.
	ListTraceEventsByProposal(ctx context.Context, userID, proposalID uuid.UUID, sessionID *uuid.UUID) ([]models.AgentTraceEvent, error)

	// ListTraceEdgesByProposal lists persisted trace edges for userID's
	// proposalID, optionally also matching sessionID, oldest first.
	ListTraceEdgesByProposal(ctx context.Context, userID, proposalID uuid.UUID, sessionID *uuid.UUID) ([]models.AgentTraceEdge, error)

	// CreateTraceEvent persists a new agent trace event.
	CreateTraceEvent(ctx context.Context, event *models.AgentTraceEvent) error

	// CreateTraceEdge persists a new agent trace edge.
	CreateTraceEdge(ctx context.Context, edge *models.AgentTraceEdge) error

	// --- Web search ---

	// CreateWebSearchRun persists a new web search run.
	CreateWebSearchRun(ctx context.Context, run *models.DocWebSearchRun) error

	// UpdateWebSearchRunFields applies a partial column update to the web
	// search run with the given ID.
	UpdateWebSearchRunFields(ctx context.Context, runID uuid.UUID, updates map[string]any) error

	// CreateWebSnapshot persists a new web snapshot.
	CreateWebSnapshot(ctx context.Context, snapshot *models.DocWebSnapshot) error

	// FindWebSnapshotForUser loads a web snapshot scoped to userID.
	FindWebSnapshotForUser(ctx context.Context, snapshotID, userID uuid.UUID) (*models.DocWebSnapshot, error)

	// --- Skills ---

	// FindSkillPrompt loads the skill row matching slug + targetType
	// (used to fetch operator-editable system prompts for the paradigm
	// distiller / doc summarizer, single-source-of-truth over the
	// baked-in constants).
	FindSkillPrompt(ctx context.Context, slug, targetType string) (*models.Skill, error)
}
