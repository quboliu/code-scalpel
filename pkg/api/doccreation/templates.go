package doccreation

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

var (
	templateUUIDPattern           = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`)
	templateCitationMarkerPattern = regexp.MustCompile(`\[\^wd-[0-9]+\]`)
)

// ListTemplates returns active template versions visible to the user.
// ListTemplates 列出对 userID 可见的写作范式版本（system + 自有）。
// q 可选：非空时按范式名称模糊搜索（@writing_paradigm 候选浮层用，ADR 0015 §A.3）。
func (s *Service) ListTemplates(userID uuid.UUID, q string) ([]templateVersionRecord, int64, error) {
	var records []templateVersionRecord
	query := s.db.Table("document_template_versions v").
		Select(`v.id, v.template_id, t.slug AS template_slug, t.name AS template_name,
			v.version_no, v.body_markdown, v.schema_version, v.paradigm_json,
			v.variables_schema, v.diagram_slots,
			v.sample_context, v.status, v.created_at, v.updated_at`).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.status = ? AND t.status = ?", models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm())
	if q = strings.TrimSpace(q); q != "" {
		query = query.Where("LOWER(t.name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}
	err := query.
		Order("t.category ASC, t.name ASC, v.version_no DESC").
		Scan(&records).Error
	if err != nil {
		return nil, 0, err
	}
	return records, int64(len(records)), nil
}

func (s *Service) CreateTemplateFromDraft(ctx context.Context, userID, documentID uuid.UUID, req CreateTemplateFromDraftRequest) (*models.DocumentTemplate, templateVersionRecord, bool, []string, *models.DLPScanRun, []models.DLPFinding, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, templateVersionRecord{}, false, nil, nil, nil, ErrInvalidRequest
	}
	var template models.DocumentTemplate
	var version models.DocumentTemplateVersion
	var removedMarkers []string
	var dlpRun *models.DLPScanRun
	var dlpFindings []models.DLPFinding
	err := s.db.Transaction(func(tx *gorm.DB) error {
		doc, err := s.findOwnedDocumentWithDB(tx, userID, documentID)
		if err != nil {
			return err
		}
		markdown := strings.TrimSpace(doc.Markdown)
		var sourceRevisionID *uuid.UUID
		if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
			revisionID, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
			if err != nil {
				return ErrInvalidRequest
			}
			revision, revisionDoc, err := s.findOwnedRevisionWithDB(tx, userID, revisionID)
			if err != nil {
				return err
			}
			if revisionDoc.ID != doc.ID {
				return ErrRevisionNotFound
			}
			markdown = strings.TrimSpace(revision.MarkdownSnapshot)
			sourceRevisionID = &revision.ID
		} else if doc.CurrentRevisionID != nil {
			revision, err := s.findCurrentRevisionWithDB(tx, doc)
			if err != nil {
				return err
			}
			if revision != nil {
				markdown = strings.TrimSpace(revision.MarkdownSnapshot)
				sourceRevisionID = &revision.ID
			}
		}
		body, markers := generalizeTemplateMarkdown(doc.Title, markdown, req.Sanitize)
		if strings.TrimSpace(body) == "" {
			return ErrInvalidRequest
		}
		removedMarkers = markers
		if req.Sanitize {
			run, findings, redacted, err := s.runAndPersistDLP(ctx, tx, userID, &doc.ID, sourceRevisionID, nil, nil, models.DLPScanScopeTemplateCreate, models.DLPScanModeRedact, body, map[string]any{
				"template_name": name,
				"template_slug": strings.TrimSpace(req.Slug),
			})
			if err != nil {
				return err
			}
			body = redacted
			dlpRun = run
			dlpFindings = findings
			for i := range findings {
				finding := findings[i]
				removedMarkers = appendUniqueString(removedMarkers, "dlp_"+finding.FindingType)
			}
		}
		baseSlug := slugifyTemplateSlug(firstNonEmpty(req.Slug, name))
		slug, err := s.uniqueTemplateSlugWithDB(tx, baseSlug)
		if err != nil {
			return err
		}
		templateID := uuid.New()
		versionID := uuid.New()
		template = models.DocumentTemplate{
			ID:          templateID,
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Description),
			Category:    "workbench-doc",
			Tags:        normalizeTags(append([]string{"workbench-doc", "generated-template"}, req.Tags...)),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.Create(&template).Error; err != nil {
			return err
		}
		version = models.DocumentTemplateVersion{
			ID:              versionID,
			TemplateID:      templateID,
			VersionNo:       1,
			BodyMarkdown:    body,
			VariablesSchema: `{"title":{"type":"string"},"goal":{"type":"string"}}`,
			DiagramSlots:    "[]",
			SampleContext: mustMarshalMap(map[string]any{
				"source":      "workbench_doc",
				"document_id": doc.ID.String(),
				"sanitized":   req.Sanitize,
			}),
			Status:    models.DocumentTemplateStatusActive,
			CreatedBy: &userID,
		}
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if err := tx.Model(&template).Update("default_version_id", version.ID).Error; err != nil {
			return err
		}
		template.DefaultVersionID = &version.ID
		return nil
	})
	if err != nil {
		return nil, templateVersionRecord{}, false, nil, nil, nil, err
	}
	record := templateVersionRecord{
		ID:              version.ID,
		TemplateID:      version.TemplateID,
		TemplateSlug:    template.Slug,
		TemplateName:    template.Name,
		VersionNo:       version.VersionNo,
		BodyMarkdown:    version.BodyMarkdown,
		SchemaVersion:   version.SchemaVersion,
		ParadigmJSON:    version.ParadigmJSON,
		VariablesSchema: version.VariablesSchema,
		DiagramSlots:    version.DiagramSlots,
		SampleContext:   version.SampleContext,
		Status:          version.Status,
		CreatedAt:       version.CreatedAt,
		UpdatedAt:       version.UpdatedAt,
	}
	return &template, record, req.Sanitize, removedMarkers, dlpRun, dlpFindings, nil
}

func (s *Service) uniqueTemplateSlugWithDB(db *gorm.DB, baseSlug string) (string, error) {
	baseSlug = slugifyTemplateSlug(baseSlug)
	for index := 0; index < 100; index++ {
		candidate := baseSlug
		if index > 0 {
			candidate = fmt.Sprintf("%s-%d", baseSlug, index+1)
		}
		var count int64
		if err := db.Model(&models.DocumentTemplate{}).Where("slug = ?", candidate).Count(&count).Error; err != nil {
			return "", err
		}
		if count == 0 {
			return candidate, nil
		}
	}
	return "", ErrInvalidRequest
}

func generalizeTemplateMarkdown(documentTitle, markdown string, sanitize bool) (string, []string) {
	body := strings.TrimSpace(markdown)
	if body == "" {
		body = "# " + strings.TrimSpace(documentTitle)
	}
	body = replaceFirstH1WithTemplateTitle(body)
	removedMarkers := []string{}
	if sanitize {
		body, removedMarkers = sanitizeWorkbenchTemplateMarkdown(body)
	}
	return strings.TrimSpace(body), removedMarkers
}

func replaceFirstH1WithTemplateTitle(markdown string) string {
	lines := strings.Split(strings.TrimSpace(markdown), "\n")
	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "# ") {
			lines[i] = "# {{ title }}"
			return strings.Join(lines, "\n")
		}
	}
	return "# {{ title }}\n\n" + strings.TrimSpace(markdown)
}

func sanitizeWorkbenchTemplateMarkdown(markdown string) (string, []string) {
	lines := strings.Split(markdown, "\n")
	out := make([]string, 0, len(lines))
	removed := []string{}
	skippingCitationSection := false
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "## ") && trimmed != "## 引用与证据" {
			skippingCitationSection = false
		}
		if trimmed == "## 引用与证据" {
			skippingCitationSection = true
			removed = appendUniqueString(removed, "citation_section")
			continue
		}
		if skippingCitationSection {
			continue
		}
		if strings.Contains(trimmed, "workbench-doc-diagram:") {
			removed = appendUniqueString(removed, "diagram_marker")
			continue
		}
		if strings.HasPrefix(trimmed, "[^wd-") && strings.Contains(trimmed, "]:") {
			removed = appendUniqueString(removed, "citation_footnote")
			continue
		}
		cleaned := templateCitationMarkerPattern.ReplaceAllString(line, "")
		if cleaned != line {
			removed = appendUniqueString(removed, "citation_marker")
		}
		uuidCleaned := templateUUIDPattern.ReplaceAllString(cleaned, "{{ project_or_asset_id }}")
		if uuidCleaned != cleaned {
			removed = appendUniqueString(removed, "uuid")
		}
		out = append(out, strings.TrimRight(uuidCleaned, " "))
	}
	return strings.TrimSpace(strings.Join(out, "\n")), removed
}

func slugifyTemplateSlug(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	var b strings.Builder
	lastDash := false
	for _, r := range value {
		switch {
		case r >= 'a' && r <= 'z':
			b.WriteRune(r)
			lastDash = false
		case r >= '0' && r <= '9':
			b.WriteRune(r)
			lastDash = false
		case !lastDash:
			b.WriteRune('-')
			lastDash = true
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		slug = "workbench-doc-template"
	}
	if len(slug) > 120 {
		slug = strings.Trim(slug[:120], "-")
	}
	if slug == "" {
		return "workbench-doc-template"
	}
	return slug
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

func appendUniqueString(values []string, value string) []string {
	for _, existing := range values {
		if existing == value {
			return values
		}
	}
	return append(values, value)
}
