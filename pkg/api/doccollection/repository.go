package doccollection

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// TagCountRow is a raw aggregation row from Repository.ListTagCounts, before
// the service adapts it into the TagCount response DTO.
type TagCountRow struct {
	Tag       string
	Count     int64
	Namespace string
	Color     string
}

// Repository abstracts the persistence operations Service needs for document
// collections, documents, tags, publish/fork lifecycle, skills and template
// bindings, isolating GORM (table names, scopes, raw SQL, transactions)
// behind an interface so Service can be reasoned about and tested without a
// live database.
//
// Errors are passed through unwrapped from the underlying store — callers
// still match not-found conditions via errors.Is(err, gorm.ErrRecordNotFound).
type Repository interface {
	// --- Collections ---

	// ListCollectionsOwnedBy returns userID's collections ordered by
	// sort_order then created_at.
	ListCollectionsOwnedBy(ctx context.Context, userID uuid.UUID) ([]models.DocumentCollection, error)

	// FindCollectionBySlug loads the collection owned by userID with the
	// given slug.
	FindCollectionBySlug(ctx context.Context, userID uuid.UUID, slug string) (*models.DocumentCollection, error)

	// CreateCollection persists a new collection, populating generated
	// fields (id, timestamps) on the passed struct.
	CreateCollection(ctx context.Context, collection *models.DocumentCollection) error

	// FindOwnedCollection loads the collection identified by collectionID
	// scoped to userID.
	FindOwnedCollection(ctx context.Context, collectionID, userID uuid.UUID) (*models.DocumentCollection, error)

	// FindCollectionByID loads a collection by primary key without an
	// ownership scope (used to reload after a prior owner-scoped write
	// already validated ownership).
	FindCollectionByID(ctx context.Context, collectionID uuid.UUID) (*models.DocumentCollection, error)

	// UpdateCollectionFields applies a partial column update to the
	// collection with the given ID.
	UpdateCollectionFields(ctx context.Context, collectionID uuid.UUID, updates map[string]interface{}) error

	// CountCollectionsBySlug counts userID's collections with the given
	// slug. Used by the unique-slug resolver.
	CountCollectionsBySlug(ctx context.Context, userID uuid.UUID, slug string) (int64, error)

	// DeleteCollectionCascade deletes every document in collectionID and
	// then the collection itself, atomically.
	DeleteCollectionCascade(ctx context.Context, collectionID uuid.UUID) error

	// --- Documents: read ---

	// ListDocumentsByCollection returns documents in collectionID, pinned
	// first, optionally filtered to those whose tags array contains tag
	// (tag is assumed already trimmed; empty means no filter).
	ListDocumentsByCollection(ctx context.Context, collectionID uuid.UUID, tag string) ([]models.Document, error)

	// ListPublicDocuments returns the page of published documents matching
	// filter plus the total match count.
	ListPublicDocuments(ctx context.Context, filter PublicDocumentListFilter) ([]models.Document, int64, error)

	// ListOwnedDocumentsForStudio returns userID's own non-archived
	// documents across all owned collections, matching filter. Callers
	// should short-circuit filter.IDs != nil && len(filter.IDs) == 0
	// themselves (no candidates) before calling.
	ListOwnedDocumentsForStudio(ctx context.Context, userID uuid.UUID, filter StudioDocumentListFilter) ([]models.Document, error)

	// FindOwnedDocument loads the document identified by documentID scoped
	// to userID.
	FindOwnedDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error)

	// FindReadableDocument loads a document visible to userID either as
	// owner or as a collaborator.
	FindReadableDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error)

	// FindPublishedDocumentPublic loads documentID only if it currently
	// carries a public published revision. It returns the raw row (live
	// markdown/content); callers that need the published snapshot must
	// overlay it themselves (see Service.applyPublishedSnapshotsForPublic).
	FindPublishedDocumentPublic(ctx context.Context, documentID uuid.UUID) (*models.Document, error)

	// FindDocumentByID loads a document by primary key without an
	// ownership scope (used to reload after a prior owner-scoped write
	// already validated ownership).
	FindDocumentByID(ctx context.Context, documentID uuid.UUID) (*models.Document, error)

	// FindDocumentByIDInCollection loads a document scoped to a specific
	// collection (used to validate a candidate parent document).
	FindDocumentByIDInCollection(ctx context.Context, documentID, collectionID uuid.UUID) (*models.Document, error)

	// FindActiveDocumentBySpaceSource returns the oldest non-archived
	// document owned by userID that was created from spaceItemID, if any.
	FindActiveDocumentBySpaceSource(ctx context.Context, userID, spaceItemID uuid.UUID) (*models.Document, error)

	// FindDocumentAttachments returns just the persisted attachments JSON
	// for documentID (used to re-read after a jsonb-merge update).
	FindDocumentAttachments(ctx context.Context, documentID uuid.UUID) (string, error)

	// --- Documents: write ---

	// CreateDocument persists a new document, populating generated fields
	// (id, timestamps) on the passed struct.
	CreateDocument(ctx context.Context, doc *models.Document) error

	// UpdateDocumentFields applies a partial column update to the document
	// with the given ID.
	UpdateDocumentFields(ctx context.Context, documentID uuid.UUID, updates map[string]interface{}) error

	// PatchDocumentAttachments merges patchJSON into documents.attachments
	// using a jsonb `||` merge so concurrent writers touching different
	// attachment keys do not clobber each other (ADR 0010).
	PatchDocumentAttachments(ctx context.Context, documentID uuid.UUID, patchJSON string) error

	// DeleteDocumentByID deletes the document with the given ID.
	DeleteDocumentByID(ctx context.Context, documentID uuid.UUID) error

	// --- Publish / fork ---

	// PublishDocument atomically snapshots the live body into a revision
	// (if needed) and points published_revision_id/current_revision_id at
	// it, scoped to userID. expectedRevisionID, when non-nil, must match
	// the document's current revision or ErrVersionConflict is returned.
	// Returns ErrDocumentNotFound when documentID is not owned by userID.
	PublishDocument(ctx context.Context, userID, documentID uuid.UUID, expectedRevisionID *uuid.UUID) error

	// UnpublishDocument atomically clears published_revision_id and flips
	// visibility back to private, scoped to userID. Returns
	// ErrDocumentNotFound when documentID is not owned by userID.
	UnpublishDocument(ctx context.Context, userID, documentID uuid.UUID) error

	// ExistingActiveDocumentFork returns the id of userID's existing
	// non-archived fork of srcID, if any.
	ExistingActiveDocumentFork(ctx context.Context, userID, srcID uuid.UUID) (*uuid.UUID, error)

	// FindRevisionByID loads a single document revision by primary key.
	FindRevisionByID(ctx context.Context, revisionID uuid.UUID) (*models.DocumentRevision, error)

	// FindRevisionsByIDs loads document revisions by primary key, used to
	// batch-resolve published snapshots for a page of documents.
	FindRevisionsByIDs(ctx context.Context, revisionIDs []uuid.UUID) ([]models.DocumentRevision, error)

	// --- Tags ---

	// ListTagCounts aggregates tag occurrences across non-archived
	// documents in collectionID, joined against tag_metadata.
	ListTagCounts(ctx context.Context, collectionID uuid.UUID) ([]TagCountRow, error)

	// UpsertTagAndMaybeRename upserts tag_metadata for finalName (seeding
	// from the currentName row when present) and, if finalName differs
	// from currentName, rewrites every document's tags array in
	// collectionID and removes the old tag_metadata row. Atomic.
	UpsertTagAndMaybeRename(ctx context.Context, collectionID, userID uuid.UUID, currentName, finalName string, req UpdateTagRequest) error

	// RemoveTagEverywhere removes name from every document's tags array in
	// collectionID and deletes its tag_metadata row. Atomic.
	RemoveTagEverywhere(ctx context.Context, collectionID uuid.UUID, name string) error

	// MergeTagEverywhere replaces every occurrence of from with to across
	// collectionID's documents and removes from's tag_metadata row (to's
	// metadata is preserved). Atomic.
	MergeTagEverywhere(ctx context.Context, collectionID uuid.UUID, from, to string) error

	// MergeAutoTags overwrites documentID's tags column with the JSON
	// encoding of merged and upserts a tag_metadata row (namespace=auto)
	// for each tag in added, without clobbering an existing row. Atomic.
	MergeAutoTags(ctx context.Context, documentID uuid.UUID, merged []string, added []string, userID uuid.UUID) error

	// --- Skills ---

	// FindSkillBySlug loads the skill row matching slug + targetType.
	FindSkillBySlug(ctx context.Context, slug, targetType string) (*models.Skill, error)

	// ListSkillsByTargetTypeAndStatus lists skills matching targetType and
	// status, ordered by slug.
	ListSkillsByTargetTypeAndStatus(ctx context.Context, targetType, status string) ([]models.Skill, error)

	// --- Templates ---

	// FindActiveTemplateVersion loads an active template version by ID.
	FindActiveTemplateVersion(ctx context.Context, versionID uuid.UUID) (*models.DocumentTemplateVersion, error)

	// FindVisibleTemplate loads templateID if it is visible to userID
	// (owned or public) and not archived.
	FindVisibleTemplate(ctx context.Context, templateID, userID uuid.UUID) (*models.DocumentTemplate, error)

	// FindTemplateVersionByTemplate loads an active version scoped to a
	// specific template.
	FindTemplateVersionByTemplate(ctx context.Context, templateID, versionID uuid.UUID) (*models.DocumentTemplateVersion, error)
}
