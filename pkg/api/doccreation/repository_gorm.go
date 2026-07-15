package doccreation

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// WithinTx runs fn against a Repository bound to a single database
// transaction.
func (r *gormRepository) WithinTx(ctx context.Context, fn func(tx Repository) error) error {
	return r.db.WithContext(ctx).Transaction(func(txDB *gorm.DB) error {
		return fn(&gormRepository{db: txDB})
	})
}

// --- Documents ---

func (r *gormRepository) FindOwnedDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := r.db.WithContext(ctx).Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error
	if err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindReadableDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := r.db.WithContext(ctx).Table("documents").
		Select("documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.id = ? AND (documents.owner_id = ? OR dco.user_id IS NOT NULL)", documentID, userID).
		First(&doc).Error
	if err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindDocumentCollaboratorRole(ctx context.Context, documentID, userID uuid.UUID) (string, error) {
	var role string
	err := r.db.WithContext(ctx).Model(&models.DocumentCollaborator{}).
		Select("role").
		Where("document_id = ? AND user_id = ?", documentID, userID).
		Scan(&role).Error
	if err != nil {
		return "", err
	}
	return role, nil
}

func (r *gormRepository) FindDocumentByID(ctx context.Context, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).First(&doc, "id = ?", documentID).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindDocumentTitleAndMarkdown(ctx context.Context, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).Select("id", "title", "markdown").First(&doc, "id = ?", documentID).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) CreateDocument(ctx context.Context, doc *models.Document) error {
	return r.db.WithContext(ctx).Create(doc).Error
}

func (r *gormRepository) UpdateDocumentFields(ctx context.Context, documentID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.Document{}).Where("id = ?", documentID).Updates(updates).Error
}

func (r *gormRepository) PatchDocumentAttachments(ctx context.Context, documentID uuid.UUID, patchJSON string) error {
	return r.db.WithContext(ctx).Model(&models.Document{}).Where("id = ?", documentID).
		Update("attachments", gorm.Expr("COALESCE(attachments, '{}'::jsonb) || ?::jsonb", patchJSON)).Error
}

func (r *gormRepository) ListOwnedOrSharedDrafts(ctx context.Context, collectionID, userID uuid.UUID) ([]models.Document, error) {
	var docs []models.Document
	err := r.db.WithContext(ctx).Table("documents").
		Select("DISTINCT documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.is_archived = false AND (documents.collection_id = ? OR dco.user_id IS NOT NULL)", collectionID).
		Order("is_pinned DESC, updated_at DESC, created_at DESC").
		Find(&docs).Error
	if err != nil {
		return nil, err
	}
	return docs, nil
}

func (r *gormRepository) sourceDocumentsQuery(ctx context.Context, userID uuid.UUID) *gorm.DB {
	return r.db.WithContext(ctx).Table("documents").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.is_archived = false AND (documents.owner_id = ? OR dco.user_id IS NOT NULL)", userID)
}

func (r *gormRepository) CountSourceDocuments(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := r.sourceDocumentsQuery(ctx, userID).Select("COUNT(DISTINCT documents.id)").Scan(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (r *gormRepository) ListSourceDocumentsRaw(ctx context.Context, userID uuid.UUID, limit int) ([]models.Document, error) {
	var docs []models.Document
	err := r.sourceDocumentsQuery(ctx, userID).
		Select("DISTINCT documents.*").
		Order("documents.is_pinned DESC, documents.updated_at DESC, documents.created_at DESC").
		Limit(limit).
		Find(&docs).Error
	if err != nil {
		return nil, err
	}
	return docs, nil
}

// --- Draft collection ---

func (r *gormRepository) FindCollectionBySlug(ctx context.Context, userID uuid.UUID, slug string) (*models.DocumentCollection, error) {
	var collection models.DocumentCollection
	err := r.db.WithContext(ctx).Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("slug = ?", slug).
		First(&collection).Error
	if err != nil {
		return nil, err
	}
	return &collection, nil
}

func (r *gormRepository) CreateCollection(ctx context.Context, collection *models.DocumentCollection) error {
	return r.db.WithContext(ctx).Create(collection).Error
}

// --- Revisions ---

func (r *gormRepository) CreateRevision(ctx context.Context, revision *models.DocumentRevision) error {
	return r.db.WithContext(ctx).Create(revision).Error
}

func (r *gormRepository) FindRevisionInDocument(ctx context.Context, revisionID, documentID uuid.UUID) (*models.DocumentRevision, error) {
	var revision models.DocumentRevision
	err := r.db.WithContext(ctx).Where("id = ? AND document_id = ?", revisionID, documentID).First(&revision).Error
	if err != nil {
		return nil, err
	}
	return &revision, nil
}

func (r *gormRepository) FindRevisionByID(ctx context.Context, revisionID uuid.UUID) (*models.DocumentRevision, error) {
	var revision models.DocumentRevision
	if err := r.db.WithContext(ctx).First(&revision, "id = ?", revisionID).Error; err != nil {
		return nil, err
	}
	return &revision, nil
}

func (r *gormRepository) ListRevisionsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentRevision, error) {
	var revisions []models.DocumentRevision
	if err := r.db.WithContext(ctx).Where("document_id = ?", documentID).Order("created_at DESC").Find(&revisions).Error; err != nil {
		return nil, err
	}
	return revisions, nil
}

// --- Plans ---

func (r *gormRepository) CreatePlan(ctx context.Context, plan *models.DocCreationPlan) error {
	return r.db.WithContext(ctx).Create(plan).Error
}

func (r *gormRepository) FindOwnedPlan(ctx context.Context, planID, userID uuid.UUID) (*models.DocCreationPlan, error) {
	var plan models.DocCreationPlan
	err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", planID, userID).First(&plan).Error
	if err != nil {
		return nil, err
	}
	return &plan, nil
}

func (r *gormRepository) FindOwnedPlanForUpdate(ctx context.Context, planID, userID uuid.UUID) (*models.DocCreationPlan, error) {
	var plan models.DocCreationPlan
	err := r.db.WithContext(ctx).
		Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("id = ? AND user_id = ?", planID, userID).
		First(&plan).Error
	if err != nil {
		return nil, err
	}
	return &plan, nil
}

func (r *gormRepository) FindPlanByID(ctx context.Context, planID uuid.UUID) (*models.DocCreationPlan, error) {
	var plan models.DocCreationPlan
	if err := r.db.WithContext(ctx).First(&plan, "id = ?", planID).Error; err != nil {
		return nil, err
	}
	return &plan, nil
}

func (r *gormRepository) UpdatePlanFields(ctx context.Context, planID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.DocCreationPlan{}).Where("id = ?", planID).Updates(updates).Error
}

// --- Presets ---

func (r *gormRepository) ListPresetsByUser(ctx context.Context, userID uuid.UUID) ([]models.DocCreationPreset, error) {
	var presets []models.DocCreationPreset
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("updated_at DESC").Find(&presets).Error; err != nil {
		return nil, err
	}
	return presets, nil
}

func (r *gormRepository) CountPresetsByName(ctx context.Context, userID uuid.UUID, name string) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.DocCreationPreset{}).Where("user_id = ? AND name = ?", userID, name).Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) CreatePreset(ctx context.Context, preset *models.DocCreationPreset) error {
	return r.db.WithContext(ctx).Create(preset).Error
}

func (r *gormRepository) FindOwnedPreset(ctx context.Context, presetID, userID uuid.UUID) (*models.DocCreationPreset, error) {
	var preset models.DocCreationPreset
	err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", presetID, userID).First(&preset).Error
	if err != nil {
		return nil, err
	}
	return &preset, nil
}

func (r *gormRepository) UpdatePresetFields(ctx context.Context, presetID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.DocCreationPreset{}).Where("id = ?", presetID).Updates(updates).Error
}

func (r *gormRepository) DeletePresetByID(ctx context.Context, presetID uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&models.DocCreationPreset{}, "id = ?", presetID).Error
}

// --- Writing paradigms (document templates) ---

func (r *gormRepository) visibleTemplatesQuery(ctx context.Context, userID uuid.UUID) *gorm.DB {
	return r.db.WithContext(ctx).Model(&models.DocumentTemplate{}).
		Where("status <> ?", models.DocumentTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm())
}

func (r *gormRepository) CountVisibleTemplates(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := r.visibleTemplatesQuery(ctx, userID).Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (r *gormRepository) ListVisibleTemplates(ctx context.Context, userID uuid.UUID) ([]models.DocumentTemplate, error) {
	var templates []models.DocumentTemplate
	if err := r.visibleTemplatesQuery(ctx, userID).Order("visibility ASC, category ASC, name ASC").Find(&templates).Error; err != nil {
		return nil, err
	}
	return templates, nil
}

func (r *gormRepository) FindVisibleTemplate(ctx context.Context, templateID, userID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := r.db.WithContext(ctx).Where("id = ? AND status <> ?", templateID, models.DocumentTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&template).Error
	if err != nil {
		return nil, err
	}
	return &template, nil
}

func (r *gormRepository) FindTemplateForMutation(ctx context.Context, templateID, userID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := r.db.WithContext(ctx).Where("id = ? AND status = ?", templateID, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).Gorm()).
		First(&template).Error
	if err != nil {
		return nil, err
	}
	return &template, nil
}

func (r *gormRepository) ListTemplateVersionsByTemplate(ctx context.Context, templateID uuid.UUID) ([]models.DocumentTemplateVersion, error) {
	var versions []models.DocumentTemplateVersion
	err := r.db.WithContext(ctx).Where("template_id = ?", templateID).Order("version_no DESC").Find(&versions).Error
	if err != nil {
		return nil, err
	}
	return versions, nil
}

func (r *gormRepository) CountActiveTemplateVersionsByTemplate(ctx context.Context, templateID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.DocumentTemplateVersion{}).
		Where("template_id = ? AND status = ?", templateID, models.DocumentTemplateStatusActive).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) FindActiveTemplateVersionByID(ctx context.Context, versionID, templateID uuid.UUID) (*models.DocumentTemplateVersion, error) {
	var version models.DocumentTemplateVersion
	err := r.db.WithContext(ctx).First(&version, "id = ? AND template_id = ? AND status = ?", versionID, templateID, models.DocumentTemplateStatusActive).Error
	if err != nil {
		return nil, err
	}
	return &version, nil
}

func (r *gormRepository) CountActiveTemplateVersion(ctx context.Context, versionID, templateID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.DocumentTemplateVersion{}).
		Where("id = ? AND template_id = ? AND status = ?", versionID, templateID, models.DocumentTemplateStatusActive).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) FindLatestActiveTemplateVersion(ctx context.Context, templateID uuid.UUID) (*models.DocumentTemplateVersion, error) {
	var version models.DocumentTemplateVersion
	err := r.db.WithContext(ctx).Where("template_id = ? AND status = ?", templateID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error
	if err != nil {
		return nil, err
	}
	return &version, nil
}

func (r *gormRepository) MaxTemplateVersionNo(ctx context.Context, templateID uuid.UUID) (int, error) {
	var maxVersion int
	err := r.db.WithContext(ctx).Model(&models.DocumentTemplateVersion{}).
		Where("template_id = ?", templateID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersion).Error
	if err != nil {
		return 0, err
	}
	return maxVersion, nil
}

func (r *gormRepository) CreateTemplate(ctx context.Context, template *models.DocumentTemplate) error {
	return r.db.WithContext(ctx).Create(template).Error
}

func (r *gormRepository) CreateTemplateVersion(ctx context.Context, version *models.DocumentTemplateVersion) error {
	return r.db.WithContext(ctx).Create(version).Error
}

func (r *gormRepository) UpdateTemplateFields(ctx context.Context, templateID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.DocumentTemplate{}).Where("id = ?", templateID).Updates(updates).Error
}

func (r *gormRepository) CountTemplatesBySlug(ctx context.Context, slug string) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.DocumentTemplate{}).Where("slug = ?", slug).Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) boundParadigmDocumentsQuery(ctx context.Context, versionIDs []uuid.UUID, userID uuid.UUID) *gorm.DB {
	return r.db.WithContext(ctx).Table("documents AS d").
		Joins("JOIN document_template_versions AS v ON v.id = d.bound_template_version_id").
		Where("d.bound_template_version_id IN ?", versionIDs).
		Scopes(assets.Scope("d").Own(userID).Gorm())
}

func (r *gormRepository) CountDocumentsBoundToVersions(ctx context.Context, versionIDs []uuid.UUID, userID uuid.UUID) (int64, error) {
	var total int64
	if err := r.boundParadigmDocumentsQuery(ctx, versionIDs, userID).Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (r *gormRepository) ListDocumentsBoundToVersions(ctx context.Context, versionIDs []uuid.UUID, userID uuid.UUID) ([]BoundParadigmDocumentRow, error) {
	var rows []BoundParadigmDocumentRow
	err := r.boundParadigmDocumentsQuery(ctx, versionIDs, userID).
		Select("d.id, d.title, d.bound_template_version_id, v.version_no").
		Order("d.title ASC, d.id ASC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) CountBoundParadigmDocuments(ctx context.Context, templateID, userID uuid.UUID) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Table("documents AS d").
		Joins("JOIN document_template_versions AS v ON v.id = d.bound_template_version_id").
		Where("v.template_id = ?", templateID).
		Scopes(assets.Scope("d").Own(userID).Gorm()).
		Count(&total).Error
	if err != nil {
		return 0, err
	}
	return total, nil
}

const templateVersionRecordSelect = `v.id, v.template_id, t.slug AS template_slug, t.name AS template_name,
	v.version_no, v.body_markdown, v.schema_version, v.paradigm_json,
	v.variables_schema, v.diagram_slots,
	v.sample_context, v.status, v.created_at, v.updated_at`

func (r *gormRepository) FindTemplateVersionRecord(ctx context.Context, versionID, userID uuid.UUID) (*templateVersionRecord, error) {
	var record templateVersionRecord
	err := r.db.WithContext(ctx).Table("document_template_versions v").
		Select(templateVersionRecordSelect).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ? AND t.status = ?", versionID, models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm()).
		Scan(&record).Error
	if err != nil {
		return nil, err
	}
	return &record, nil
}

func (r *gormRepository) ListActiveTemplateVersionRecords(ctx context.Context, userID uuid.UUID, query string) ([]templateVersionRecord, error) {
	var records []templateVersionRecord
	q := r.db.WithContext(ctx).Table("document_template_versions v").
		Select(templateVersionRecordSelect).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.status = ? AND t.status = ?", models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm())
	if query != "" {
		q = q.Where("LOWER(t.name) LIKE ?", "%"+strings.ToLower(query)+"%")
	}
	err := q.Order("t.category ASC, t.name ASC, v.version_no DESC").Scan(&records).Error
	if err != nil {
		return nil, err
	}
	return records, nil
}

// documentTemplatePublishConfig describes how document templates plug into
// the shared assets.PublishPointer/UnpublishPointer generic helpers.
func documentTemplatePublishConfig() assets.PublishPointerConfig[models.DocumentTemplate] {
	return assets.PublishPointerConfig[models.DocumentTemplate]{
		Model:        &models.DocumentTemplate{},
		PublicValue:  models.DocumentTemplateVisibilityPublic,
		PrivateValue: models.DocumentTemplateVisibilityPrivate,
		NotFound:     ErrDocumentTemplateNotFound,
		AssetID: func(row *models.DocumentTemplate) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *models.DocumentTemplate) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(tx *gorm.DB, row *models.DocumentTemplate) (uuid.UUID, map[string]any, error) {
			if row.DefaultVersionID == nil {
				return uuid.Nil, nil, ErrDocumentTemplatePublishMissing
			}
			var count int64
			if err := tx.Model(&models.DocumentTemplateVersion{}).
				Where("id = ? AND template_id = ? AND status = ?", *row.DefaultVersionID, row.ID, models.DocumentTemplateStatusActive).
				Count(&count).Error; err != nil {
				return uuid.Nil, nil, err
			}
			if count == 0 {
				return uuid.Nil, nil, ErrDocumentTemplatePublishMissing
			}
			return *row.DefaultVersionID, nil, nil
		},
	}
}

func (r *gormRepository) PublishTemplate(ctx context.Context, userID, templateID uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return assets.PublishPointer(tx, documentTemplatePublishConfig(), userID, templateID)
	})
}

func (r *gormRepository) UnpublishTemplate(ctx context.Context, userID, templateID uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return assets.UnpublishPointer(tx, documentTemplatePublishConfig(), userID, templateID)
	})
}

// --- Comments ---

func (r *gormRepository) ListCommentThreadsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentCommentThread, error) {
	var threads []models.DocumentCommentThread
	if err := r.db.WithContext(ctx).Where("document_id = ?", documentID).Order("updated_at DESC, created_at DESC").Find(&threads).Error; err != nil {
		return nil, err
	}
	return threads, nil
}

func (r *gormRepository) ListCommentsByThreadIDs(ctx context.Context, threadIDs []uuid.UUID) ([]models.DocumentComment, error) {
	var comments []models.DocumentComment
	if err := r.db.WithContext(ctx).Where("thread_id IN ?", threadIDs).Order("created_at ASC").Find(&comments).Error; err != nil {
		return nil, err
	}
	return comments, nil
}

func (r *gormRepository) ListCommentsByThread(ctx context.Context, threadID uuid.UUID) ([]models.DocumentComment, error) {
	var comments []models.DocumentComment
	if err := r.db.WithContext(ctx).Where("thread_id = ?", threadID).Order("created_at ASC").Find(&comments).Error; err != nil {
		return nil, err
	}
	return comments, nil
}

func (r *gormRepository) CreateCommentThread(ctx context.Context, thread *models.DocumentCommentThread) error {
	return r.db.WithContext(ctx).Create(thread).Error
}

func (r *gormRepository) CreateComment(ctx context.Context, comment *models.DocumentComment) error {
	return r.db.WithContext(ctx).Create(comment).Error
}

func (r *gormRepository) FindCommentThreadByID(ctx context.Context, threadID uuid.UUID) (*models.DocumentCommentThread, error) {
	var thread models.DocumentCommentThread
	if err := r.db.WithContext(ctx).First(&thread, "id = ?", threadID).Error; err != nil {
		return nil, err
	}
	return &thread, nil
}

func (r *gormRepository) UpdateCommentThreadFields(ctx context.Context, threadID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.DocumentCommentThread{}).Where("id = ?", threadID).Updates(updates).Error
}

// --- Collaborators ---

func (r *gormRepository) ListCollaboratorsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentCollaborator, error) {
	var collaborators []models.DocumentCollaborator
	if err := r.db.WithContext(ctx).Where("document_id = ?", documentID).Order("created_at ASC").Find(&collaborators).Error; err != nil {
		return nil, err
	}
	return collaborators, nil
}

func (r *gormRepository) FindUserByID(ctx context.Context, userID uuid.UUID) (*models.User, error) {
	var user models.User
	if err := r.db.WithContext(ctx).First(&user, "id = ?", userID).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *gormRepository) UpsertCollaborator(ctx context.Context, documentID, collaboratorUserID uuid.UUID, role string) (*models.DocumentCollaborator, error) {
	collaborator := models.DocumentCollaborator{
		DocumentID: documentID,
		UserID:     collaboratorUserID,
		Role:       role,
	}
	err := r.db.WithContext(ctx).Where("document_id = ? AND user_id = ?", documentID, collaboratorUserID).
		Assign(models.DocumentCollaborator{Role: role}).
		FirstOrCreate(&collaborator).Error
	if err != nil {
		return nil, err
	}
	return &collaborator, nil
}

func (r *gormRepository) DeleteCollaborator(ctx context.Context, documentID, collaboratorUserID uuid.UUID) error {
	return r.db.WithContext(ctx).Where("document_id = ? AND user_id = ?", documentID, collaboratorUserID).Delete(&models.DocumentCollaborator{}).Error
}

// --- Proposals ---

func (r *gormRepository) ListProposalsByDocument(ctx context.Context, documentID uuid.UUID) ([]models.DocumentChangeProposal, error) {
	var proposals []models.DocumentChangeProposal
	if err := r.db.WithContext(ctx).Where("document_id = ?", documentID).Order("created_at DESC").Find(&proposals).Error; err != nil {
		return nil, err
	}
	return proposals, nil
}

func (r *gormRepository) FindOwnedProposal(ctx context.Context, proposalID, userID uuid.UUID) (*models.DocumentChangeProposal, error) {
	var proposal models.DocumentChangeProposal
	err := r.db.WithContext(ctx).Joins("JOIN documents d ON d.id = document_change_proposals.document_id").
		Where("document_change_proposals.id = ? AND d.owner_id = ?", proposalID, userID).
		First(&proposal).Error
	if err != nil {
		return nil, err
	}
	return &proposal, nil
}

func (r *gormRepository) CreateProposal(ctx context.Context, proposal *models.DocumentChangeProposal) error {
	return r.db.WithContext(ctx).Create(proposal).Error
}

func (r *gormRepository) UpdateProposalFields(ctx context.Context, proposalID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.DocumentChangeProposal{}).Where("id = ?", proposalID).Updates(updates).Error
}

// --- Cross-domain references ---

func (r *gormRepository) CountVisibleDiagramSet(ctx context.Context, diagramSetID, userID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.DiagramSet{}).
		Where("id = ?", diagramSetID).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) FindVisibleDiagramSetSummary(ctx context.Context, diagramSetID, userID uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	err := r.db.WithContext(ctx).Select("id", "name", "engine", "source", "source_kind", "latest_version_no").
		Where("id = ?", diagramSetID).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		First(&row).Error
	if err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *gormRepository) CountVisibleProject(ctx context.Context, projectID, userID uuid.UUID) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&models.Project{}).
		Where("id = ?", projectID).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) ListOwnedOrPublicProjects(ctx context.Context, userID uuid.UUID, includePublic bool) ([]models.Project, error) {
	query := r.db.WithContext(ctx).Model(&models.Project{}).Scopes(assets.Scope("").Own(userID).Gorm())
	if includePublic {
		query = r.db.WithContext(ctx).Model(&models.Project{}).Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())
	}
	var projects []models.Project
	if err := query.Order("updated_at DESC, created_at DESC").Find(&projects).Error; err != nil {
		return nil, err
	}
	return projects, nil
}

// --- DLP ---

func (r *gormRepository) CreateDLPScanRun(ctx context.Context, run *models.DLPScanRun) error {
	return r.db.WithContext(ctx).Create(run).Error
}

func (r *gormRepository) CreateDLPFinding(ctx context.Context, finding *models.DLPFinding) error {
	return r.db.WithContext(ctx).Create(finding).Error
}

// --- Agent trace ---

func (r *gormRepository) FindAgentSessionForUser(ctx context.Context, sessionID, userID uuid.UUID) (*models.AgentSession, error) {
	var session models.AgentSession
	if err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", sessionID, userID).First(&session).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

func (r *gormRepository) ListAgentStepsBySession(ctx context.Context, sessionID uuid.UUID) ([]models.AgentStep, error) {
	var steps []models.AgentStep
	if err := r.db.WithContext(ctx).Where("session_id = ?", sessionID).Order("step_number ASC").Find(&steps).Error; err != nil {
		return nil, err
	}
	return steps, nil
}

func (r *gormRepository) CountTraceEventsByProposal(ctx context.Context, proposalID uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.AgentTraceEvent{}).Where("proposal_id = ?", proposalID).Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) ListTraceEventsByProposal(ctx context.Context, userID, proposalID uuid.UUID, sessionID *uuid.UUID) ([]models.AgentTraceEvent, error) {
	query := r.db.WithContext(ctx).Where("user_id = ? AND proposal_id = ?", userID, proposalID)
	if sessionID != nil {
		query = r.db.WithContext(ctx).Where("user_id = ? AND (proposal_id = ? OR session_id = ?)", userID, proposalID, *sessionID)
	}
	var events []models.AgentTraceEvent
	if err := query.Order("sequence_no ASC, created_at ASC").Find(&events).Error; err != nil {
		return nil, err
	}
	return events, nil
}

func (r *gormRepository) ListTraceEdgesByProposal(ctx context.Context, userID, proposalID uuid.UUID, sessionID *uuid.UUID) ([]models.AgentTraceEdge, error) {
	query := r.db.WithContext(ctx).Where("user_id = ? AND proposal_id = ?", userID, proposalID)
	if sessionID != nil {
		query = r.db.WithContext(ctx).Where("user_id = ? AND (proposal_id = ? OR session_id = ?)", userID, proposalID, *sessionID)
	}
	var edges []models.AgentTraceEdge
	if err := query.Order("created_at ASC").Find(&edges).Error; err != nil {
		return nil, err
	}
	return edges, nil
}

func (r *gormRepository) CreateTraceEvent(ctx context.Context, event *models.AgentTraceEvent) error {
	return r.db.WithContext(ctx).Create(event).Error
}

func (r *gormRepository) CreateTraceEdge(ctx context.Context, edge *models.AgentTraceEdge) error {
	return r.db.WithContext(ctx).Create(edge).Error
}

// --- Web search ---

func (r *gormRepository) CreateWebSearchRun(ctx context.Context, run *models.DocWebSearchRun) error {
	return r.db.WithContext(ctx).Create(run).Error
}

func (r *gormRepository) UpdateWebSearchRunFields(ctx context.Context, runID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.DocWebSearchRun{}).Where("id = ?", runID).Updates(updates).Error
}

func (r *gormRepository) CreateWebSnapshot(ctx context.Context, snapshot *models.DocWebSnapshot) error {
	return r.db.WithContext(ctx).Create(snapshot).Error
}

func (r *gormRepository) FindWebSnapshotForUser(ctx context.Context, snapshotID, userID uuid.UUID) (*models.DocWebSnapshot, error) {
	var snapshot models.DocWebSnapshot
	if err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", snapshotID, userID).First(&snapshot).Error; err != nil {
		return nil, err
	}
	return &snapshot, nil
}

// --- Skills ---

func (r *gormRepository) FindSkillPrompt(ctx context.Context, slug, targetType string) (*models.Skill, error) {
	var skill models.Skill
	if err := r.db.WithContext(ctx).Where("slug = ? AND target_type = ?", slug, targetType).First(&skill).Error; err != nil {
		return nil, err
	}
	return &skill, nil
}
