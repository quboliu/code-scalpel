package composerctx

import (
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

type Resolver struct {
	db                *gorm.DB
	perItemCharBudget int
	totalCharBudget   int
}

type Option func(*Resolver)

func WithBudget(perItem, total int) Option {
	return func(r *Resolver) {
		if perItem > 0 {
			r.perItemCharBudget = perItem
		}
		if total > 0 {
			r.totalCharBudget = total
		}
	}
}

func NewResolver(db *gorm.DB, opts ...Option) *Resolver {
	r := &Resolver{
		db:                db,
		perItemCharBudget: DefaultPerItemCharBudget,
		totalCharBudget:   DefaultTotalCharBudget,
	}
	for _, opt := range opts {
		opt(r)
	}
	return r
}

func (r *Resolver) Resolve(userID uuid.UUID, refs []Reference, command *CommandInvocation) Result {
	perItem, total := DefaultPerItemCharBudget, DefaultTotalCharBudget
	if r != nil {
		perItem = r.perItemCharBudget
		total = r.totalCharBudget
	}
	result := Result{
		Budget: BudgetMetadata{
			PerItemCharBudget: perItem,
			TotalCharBudget:   total,
		},
	}
	if r == nil || r.db == nil {
		for _, ref := range refs {
			result.drop(ref, DropReasonDBUnavailable)
		}
		return result
	}

	result.Command = r.resolveCommand(userID, command)

	for _, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			result.drop(ref, DropReasonInvalidID)
			continue
		}

		switch kind {
		case RefKindCodeset:
			project, err := r.lookupOwnedProject(userID, id)
			if err != nil {
				result.drop(ref, reasonFor(err))
				continue
			}
			result.Handles = append(result.Handles, HandleReference{
				Kind:    kind,
				ID:      project.ID.String(),
				InputID: id,
				Title:   project.Title,
				Name:    "project_id",
				Value:   project.ID.String(),
			})
			result.PlanEffects.SourceProjectIDs = appendUnique(result.PlanEffects.SourceProjectIDs, project.ID.String())

		case RefKindDiagramSet:
			block, err := r.lookupVisibleDiagramSet(userID, id)
			if err != nil {
				result.drop(ref, reasonFor(err))
				continue
			}
			result.appendInline(kind, id, block)
			result.PlanEffects.DiagramSetIDs = appendUnique(result.PlanEffects.DiagramSetIDs, block.ID.String())

		case RefKindDocument:
			block, err := r.lookupOwnedDocument(userID, id)
			if err != nil {
				result.drop(ref, reasonFor(err))
				continue
			}
			result.appendInline(kind, id, block)

		case RefKindWritingParadigm:
			block, err := r.lookupWritingParadigm(userID, id)
			if err != nil {
				result.drop(ref, reasonFor(err))
				continue
			}
			result.appendInline(kind, id, block)
			result.PlanEffects.DocumentTemplateVersionID = block.ID.String()

		case RefKindDiagramParadigm:
			block, err := r.lookupDiagramParadigm(userID, id)
			if err != nil {
				result.drop(ref, reasonFor(err))
				continue
			}
			result.appendInline(kind, id, block)

		case RefKindFile:
			block, err := r.lookupOwnedSpaceMarkdownFile(userID, id)
			if err != nil {
				result.drop(ref, reasonFor(err))
				continue
			}
			result.appendInline(kind, id, block)

		case RefKindSymbol:
			result.drop(ref, DropReasonUnsupportedKind)

		default:
			result.drop(ref, DropReasonUnsupportedKind)
		}
	}

	return result
}

func (r *Resolver) resolveCommand(userID uuid.UUID, command *CommandInvocation) *CommandResult {
	if command == nil {
		return nil
	}
	slug := strings.TrimSpace(command.SkillSlug)
	if slug == "" {
		return nil
	}
	var skill models.Skill
	err := r.db.Select("slug", "prompt").
		Where("slug = ? AND status = ?", slug, models.SkillStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.SkillVisibilityPublic}).Visible(userID).Gorm()).
		First(&skill).Error
	if err != nil {
		return nil
	}
	prompt := strings.TrimSpace(skill.Prompt)
	if prompt == "" {
		return nil
	}
	return &CommandResult{SkillSlug: slug, Prompt: prompt}
}

func (r *Resolver) lookupOwnedProject(userID uuid.UUID, rawID string) (projectRef, error) {
	id, err := parseUUID(rawID)
	if err != nil {
		return projectRef{}, err
	}
	var project models.Project
	err = r.db.Select("id", "name", "owner_id").
		Where("id = ?", id).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&project).Error
	if err != nil {
		return projectRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return projectRef{ID: project.ID, Title: project.Name}, nil
}

func (r *Resolver) lookupVisibleDiagramSet(userID uuid.UUID, rawID string) (inlineRef, error) {
	id, err := parseUUID(rawID)
	if err != nil {
		return inlineRef{}, err
	}
	var diagram models.DiagramSet
	err = r.db.Select("id", "name", "source", "owner_id", "source_kind").
		Where("id = ?", id).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		First(&diagram).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{ID: diagram.ID, Title: diagram.Name, Body: diagram.Source}, nil
}

func (r *Resolver) lookupOwnedDocument(userID uuid.UUID, rawID string) (inlineRef, error) {
	id, err := parseUUID(rawID)
	if err != nil {
		return inlineRef{}, err
	}
	type row struct {
		ID       uuid.UUID
		Title    string
		Markdown string
	}
	var doc row
	err = r.db.Table("documents").
		Select("documents.id AS id, documents.title AS title, documents.markdown AS markdown").
		Where("documents.id = ?", id).
		Scopes(assets.Scope("documents").Own(userID).Gorm()).
		First(&doc).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{ID: doc.ID, Title: doc.Title, Body: doc.Markdown}, nil
}

func (r *Resolver) lookupWritingParadigm(userID uuid.UUID, rawID string) (inlineRef, error) {
	id, err := parseUUID(rawID)
	if err != nil {
		return inlineRef{}, err
	}
	if block, err := r.lookupWritingParadigmVersion(userID, id); err == nil {
		return block, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return inlineRef{}, err
	}

	var tmpl models.DocumentTemplate
	err = r.db.Select("id", "name", "visibility", "owner_id", "default_version_id", "published_version_id", "status").
		Where("id = ? AND status = ?", id, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&tmpl).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	if tmpl.OwnerID == userID {
		return r.defaultDocumentTemplateVersion(&tmpl)
	}
	return r.publishedDocumentTemplateVersion(&tmpl)
}

func (r *Resolver) lookupWritingParadigmVersion(userID uuid.UUID, id uuid.UUID) (inlineRef, error) {
	type row struct {
		ID           uuid.UUID
		Name         string
		BodyMarkdown string
		VersionNo    int
	}
	var version row
	err := r.db.Table("document_template_versions v").
		Select("v.id AS id, t.name AS name, v.body_markdown AS body_markdown, v.version_no AS version_no").
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ?", id, models.DocumentTemplateStatusActive).
		Where("t.status = ?", models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm()).
		First(&version).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{
		ID:    version.ID,
		Title: fmt.Sprintf("%s v%d", version.Name, version.VersionNo),
		Body:  version.BodyMarkdown,
	}, nil
}

func (r *Resolver) publishedDocumentTemplateVersion(tmpl *models.DocumentTemplate) (inlineRef, error) {
	if tmpl.PublishedVersionID == nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, gorm.ErrRecordNotFound)
	}
	var version models.DocumentTemplateVersion
	err := r.db.Select("id", "body_markdown", "version_no").
		Where("id = ? AND template_id = ? AND status = ?", *tmpl.PublishedVersionID, tmpl.ID, models.DocumentTemplateStatusActive).
		First(&version).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{
		ID:    version.ID,
		Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
		Body:  version.BodyMarkdown,
	}, nil
}

func (r *Resolver) defaultDocumentTemplateVersion(tmpl *models.DocumentTemplate) (inlineRef, error) {
	var version models.DocumentTemplateVersion
	if tmpl.DefaultVersionID != nil {
		err := r.db.Select("id", "body_markdown", "version_no").
			Where("id = ? AND template_id = ? AND status = ?", *tmpl.DefaultVersionID, tmpl.ID, models.DocumentTemplateStatusActive).
			First(&version).Error
		if err == nil {
			return inlineRef{
				ID:    version.ID,
				Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
				Body:  version.BodyMarkdown,
			}, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
		}
	}
	err := r.db.Select("id", "body_markdown", "version_no").
		Where("template_id = ? AND status = ?", tmpl.ID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{
		ID:    version.ID,
		Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
		Body:  version.BodyMarkdown,
	}, nil
}

func (r *Resolver) lookupDiagramParadigm(userID uuid.UUID, rawID string) (inlineRef, error) {
	id, err := parseUUID(rawID)
	if err != nil {
		return inlineRef{}, err
	}
	if block, err := r.lookupDiagramParadigmVersion(userID, id); err == nil {
		return block, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return inlineRef{}, err
	}

	var tmpl models.DiagramTemplate
	err = r.db.Select("id", "name", "visibility", "owner_id", "default_version_id", "published_version_id", "status").
		Where("id = ? AND status = ?", id, models.DiagramTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&tmpl).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	if tmpl.OwnerID == userID {
		return r.defaultDiagramTemplateVersion(&tmpl)
	}
	return r.publishedDiagramTemplateVersion(&tmpl)
}

func (r *Resolver) lookupDiagramParadigmVersion(userID uuid.UUID, id uuid.UUID) (inlineRef, error) {
	type row struct {
		ID           uuid.UUID
		Name         string
		BodyMarkdown string
		VersionNo    int
	}
	var version row
	err := r.db.Table("diagram_template_versions v").
		Select("v.id AS id, t.name AS name, v.body_markdown AS body_markdown, v.version_no AS version_no").
		Joins("JOIN diagram_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ?", id, models.DiagramTemplateStatusActive).
		Where("t.status = ?", models.DiagramTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DiagramTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm()).
		First(&version).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{
		ID:    version.ID,
		Title: fmt.Sprintf("%s v%d", version.Name, version.VersionNo),
		Body:  version.BodyMarkdown,
	}, nil
}

func (r *Resolver) publishedDiagramTemplateVersion(tmpl *models.DiagramTemplate) (inlineRef, error) {
	if tmpl.PublishedVersionID == nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, gorm.ErrRecordNotFound)
	}
	var version models.DiagramTemplateVersion
	err := r.db.Select("id", "body_markdown", "version_no").
		Where("id = ? AND template_id = ? AND status = ?", *tmpl.PublishedVersionID, tmpl.ID, models.DiagramTemplateStatusActive).
		First(&version).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{
		ID:    version.ID,
		Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
		Body:  version.BodyMarkdown,
	}, nil
}

func (r *Resolver) defaultDiagramTemplateVersion(tmpl *models.DiagramTemplate) (inlineRef, error) {
	var version models.DiagramTemplateVersion
	if tmpl.DefaultVersionID != nil {
		err := r.db.Select("id", "body_markdown", "version_no").
			Where("id = ? AND template_id = ? AND status = ?", *tmpl.DefaultVersionID, tmpl.ID, models.DiagramTemplateStatusActive).
			First(&version).Error
		if err == nil {
			return inlineRef{
				ID:    version.ID,
				Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
				Body:  version.BodyMarkdown,
			}, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
		}
	}
	err := r.db.Select("id", "body_markdown", "version_no").
		Where("template_id = ? AND status = ?", tmpl.ID, models.DiagramTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	return inlineRef{
		ID:    version.ID,
		Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
		Body:  version.BodyMarkdown,
	}, nil
}

func (r *Resolver) lookupOwnedSpaceMarkdownFile(userID uuid.UUID, rawID string) (inlineRef, error) {
	id, err := parseUUID(rawID)
	if err != nil {
		return inlineRef{}, err
	}
	type row struct {
		ID          uuid.UUID
		Name        string
		ProjectName string
		Path        string
		ContentText string
		InlineData  []byte
	}
	var file row
	err = r.db.Table("project_space_items psi").
		Select("psi.id AS id, psi.name AS name, p.name AS project_name, psi.path AS path, psr.content_text AS content_text, psb.inline_data AS inline_data").
		Joins("JOIN projects p ON p.id = psi.project_id AND p.deleted_at IS NULL").
		Joins("LEFT JOIN project_space_revisions psr ON psr.id = psi.current_revision_id AND psr.deleted_at IS NULL").
		Joins("LEFT JOIN project_space_blobs psb ON psb.id = psr.blob_id AND psb.deleted_at IS NULL").
		Where("psi.id = ? AND psi.owner_id = ? AND psi.item_type = ? AND psi.file_kind = ? AND psi.deleted_at IS NULL",
			id, userID, models.SpaceItemTypeFile, models.SpaceFileKindMarkdown).
		First(&file).Error
	if err != nil {
		return inlineRef{}, refError(DropReasonNotFoundOrNotVisible, err)
	}
	body := file.ContentText
	if strings.TrimSpace(body) == "" && len(file.InlineData) > 0 {
		body = string(file.InlineData)
	}
	title := file.Name
	if file.ProjectName != "" || file.Path != "" {
		title = fmt.Sprintf("%s（%s · %s）", file.Name, file.ProjectName, file.Path)
	}
	return inlineRef{ID: file.ID, Title: title, Body: body}, nil
}

func (r *Result) appendInline(kind, inputID string, ref inlineRef) {
	body := strings.TrimSpace(ref.Body)
	block := InlineBlock{
		Kind:          kind,
		ID:            ref.ID.String(),
		InputID:       inputID,
		Title:         ref.Title,
		OriginalRunes: len([]rune(body)),
	}
	if body == "" {
		r.InlineBlocks = append(r.InlineBlocks, block)
		return
	}
	if r.Budget.UsedRunes >= r.Budget.TotalCharBudget {
		block.Omitted = true
		block.OmitReason = DropReasonBudgetExhausted
		r.Budget.Exhausted = true
		r.InlineBlocks = append(r.InlineBlocks, block)
		return
	}
	clipped, truncated := clipByBudget(body, r.Budget.PerItemCharBudget, r.Budget.TotalCharBudget-r.Budget.UsedRunes)
	block.Body = clipped
	block.Truncated = truncated
	block.IncludedRunes = len([]rune(clipped))
	r.Budget.UsedRunes += block.IncludedRunes
	if r.Budget.UsedRunes >= r.Budget.TotalCharBudget {
		r.Budget.Exhausted = true
	}
	r.InlineBlocks = append(r.InlineBlocks, block)
}

func (r *Result) drop(ref Reference, reason string) {
	r.DroppedReferences = append(r.DroppedReferences, DroppedReference{
		Kind:   strings.TrimSpace(ref.Kind),
		ID:     strings.TrimSpace(ref.ID),
		Label:  strings.TrimSpace(ref.Label),
		Reason: reason,
	})
}

func parseUUID(raw string) (uuid.UUID, error) {
	id, err := uuid.Parse(strings.TrimSpace(raw))
	if err != nil {
		return uuid.Nil, refError(DropReasonInvalidID, err)
	}
	return id, nil
}

func appendUnique(values []string, value string) []string {
	value = strings.TrimSpace(value)
	if value == "" {
		return values
	}
	for _, existing := range values {
		if existing == value {
			return values
		}
	}
	return append(values, value)
}

func clipByBudget(s string, perItem, remaining int) (string, bool) {
	limit := perItem
	if remaining > 0 && remaining < limit {
		limit = remaining
	}
	if limit < 0 {
		limit = 0
	}
	runes := []rune(s)
	if len(runes) <= limit {
		return s, false
	}
	return string(runes[:limit]), true
}

type referenceError struct {
	reason string
	err    error
}

func refError(reason string, err error) error {
	return &referenceError{reason: reason, err: err}
}

func (e *referenceError) Error() string {
	return e.err.Error()
}

func (e *referenceError) Unwrap() error {
	return e.err
}

func reasonFor(err error) string {
	var refErr *referenceError
	if errors.As(err, &refErr) {
		return refErr.reason
	}
	return DropReasonNotFoundOrNotVisible
}
