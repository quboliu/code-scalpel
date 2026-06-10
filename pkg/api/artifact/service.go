package artifact

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/access"
	generationapi "github.com/quboliu/code-scalpel/backend/pkg/api/generation"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

var (
	ErrArtifactNotFound        = errors.New("artifact not found")
	ErrArtifactProjectNotFound = errors.New("project not found")
	ErrArtifactNotAuthorized   = errors.New("not authorized to access this artifact")
	ErrArtifactInvalidFeedback = errors.New("invalid artifact feedback")
	ErrArtifactContentMissing  = errors.New("artifact content unavailable")
)

// ListArtifactsFilter contains supported list filters.
type ListArtifactsFilter struct {
	Page     int
	PageSize int
}

// Service handles artifact read access.
type Service struct {
	db                *gorm.DB
	generationService *generationapi.Service
	s3                *s3client.Client
}

// NewService creates a new artifact service.
func NewService(db *gorm.DB, generationService *generationapi.Service, s3 *s3client.Client) *Service {
	return &Service{db: db, generationService: generationService, s3: s3}
}

// ListArtifacts lists project artifacts visible to the current user.
func (s *Service) ListArtifacts(projectID, userID uuid.UUID, filter ListArtifactsFilter) ([]models.GenerationArtifact, int64, error) {
	project, err := s.findProjectForRead(projectID, userID)
	if err != nil {
		return nil, 0, err
	}

	query := s.db.Model(&models.GenerationArtifact{}).
		Where("project_id = ?", project.ID)

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var artifacts []models.GenerationArtifact
	offset := (filter.Page - 1) * filter.PageSize
	if err := query.
		Preload("GenerationRun").
		Preload("GenerationRun.DiagramSet").
		Preload("GenerationRun.DiagramSetVersion").
		Order("created_at DESC").
		Offset(offset).
		Limit(filter.PageSize).
		Find(&artifacts).Error; err != nil {
		return nil, 0, err
	}

	return artifacts, total, nil
}

// GetArtifact returns a single artifact if visible to the current user.
func (s *Service) GetArtifact(artifactID, userID uuid.UUID) (*models.GenerationArtifact, error) {
	artifact, err := s.getArtifactWithRelations(artifactID)
	if err != nil {
		return nil, err
	}

	if _, err := s.findProjectForRead(artifact.ProjectID, userID); err != nil {
		if errors.Is(err, ErrArtifactProjectNotFound) {
			return nil, ErrArtifactNotFound
		}
		return nil, err
	}

	return artifact, nil
}

// GetLineage returns the ordered lineage chain for one artifact.
func (s *Service) GetLineage(artifactID, userID uuid.UUID) ([]models.GenerationArtifact, uuid.UUID, error) {
	artifact, err := s.getArtifactWithRelations(artifactID)
	if err != nil {
		return nil, uuid.Nil, err
	}

	if _, err := s.findProjectForRead(artifact.ProjectID, userID); err != nil {
		if errors.Is(err, ErrArtifactProjectNotFound) {
			return nil, uuid.Nil, ErrArtifactNotFound
		}
		return nil, uuid.Nil, err
	}

	type lineageIDRow struct {
		ID uuid.UUID `gorm:"column:id"`
	}

	const lineageQuery = `
WITH RECURSIVE ancestors AS (
    SELECT id, parent_artifact_id, version_no, created_at
    FROM generation_artifacts
    WHERE id = ?
    UNION ALL
    SELECT parent.id, parent.parent_artifact_id, parent.version_no, parent.created_at
    FROM generation_artifacts AS parent
    JOIN ancestors ON ancestors.parent_artifact_id = parent.id
),
root AS (
    SELECT id
    FROM ancestors
    WHERE parent_artifact_id IS NULL
    ORDER BY version_no ASC, created_at ASC
    LIMIT 1
),
lineage AS (
    SELECT ga.id, ga.parent_artifact_id, ga.version_no, ga.created_at
    FROM generation_artifacts AS ga
    JOIN root ON ga.id = root.id
    UNION ALL
    SELECT child.id, child.parent_artifact_id, child.version_no, child.created_at
    FROM generation_artifacts AS child
    JOIN lineage ON child.parent_artifact_id = lineage.id
)
SELECT id
FROM lineage
ORDER BY version_no ASC, created_at ASC
`

	var rows []lineageIDRow
	if err := s.db.Raw(lineageQuery, artifact.ID).Scan(&rows).Error; err != nil {
		return nil, uuid.Nil, err
	}
	if len(rows) == 0 {
		return []models.GenerationArtifact{*artifact}, artifact.ID, nil
	}

	orderedIDs := make([]uuid.UUID, 0, len(rows))
	indexByID := make(map[uuid.UUID]int, len(rows))
	for i := range rows {
		orderedIDs = append(orderedIDs, rows[i].ID)
		indexByID[rows[i].ID] = i
	}

	var artifacts []models.GenerationArtifact
	if err := s.db.
		Preload("GenerationRun").
		Preload("GenerationRun.DiagramSet").
		Preload("GenerationRun.DiagramSetVersion").
		Preload("GenerationRun.SourceJob").
		Where("id IN ?", orderedIDs).
		Find(&artifacts).Error; err != nil {
		return nil, uuid.Nil, err
	}

	sort.Slice(artifacts, func(i, j int) bool {
		return indexByID[artifacts[i].ID] < indexByID[artifacts[j].ID]
	})

	return artifacts, orderedIDs[0], nil
}

// ListFeedback lists feedback entries for an artifact visible to the current user.
func (s *Service) ListFeedback(artifactID, userID uuid.UUID) ([]models.GenerationFeedback, int64, error) {
	artifact, err := s.getArtifactWithRelations(artifactID)
	if err != nil {
		return nil, 0, err
	}
	if _, err := s.findProjectForRead(artifact.ProjectID, userID); err != nil {
		if errors.Is(err, ErrArtifactProjectNotFound) {
			return nil, 0, ErrArtifactNotFound
		}
		return nil, 0, err
	}

	query := s.db.Model(&models.GenerationFeedback{}).Where("artifact_id = ?", artifact.ID)
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var feedback []models.GenerationFeedback
	if err := query.
		Preload("User").
		Order("created_at DESC").
		Find(&feedback).Error; err != nil {
		return nil, 0, err
	}
	return feedback, total, nil
}

// CreateFeedback stores user feedback for an artifact.
func (s *Service) CreateFeedback(artifactID, userID uuid.UUID, req CreateArtifactFeedbackRequest) (*models.GenerationFeedback, error) {
	artifact, err := s.getArtifactWithRelations(artifactID)
	if err != nil {
		return nil, err
	}
	if _, err := s.findProjectForWrite(artifact.ProjectID, userID); err != nil {
		if errors.Is(err, ErrArtifactProjectNotFound) {
			return nil, ErrArtifactNotFound
		}
		return nil, err
	}

	if strings.TrimSpace(req.FeedbackType) == "" {
		return nil, ErrArtifactInvalidFeedback
	}
	feedback := models.GenerationFeedback{
		GenerationRunID: artifact.GenerationRunID,
		ArtifactID:      artifact.ID,
		UserID:          userID,
		Rating:          req.Rating,
		FeedbackType:    strings.TrimSpace(req.FeedbackType),
		Comment:         strings.TrimSpace(req.Comment),
	}
	if err := s.db.Create(&feedback).Error; err != nil {
		return nil, err
	}

	if err := s.db.Preload("User").First(&feedback, "id = ?", feedback.ID).Error; err != nil {
		return nil, err
	}
	return &feedback, nil
}

// CreateRevisionRun clones an artifact's source run into a new pending revision run.
func (s *Service) CreateRevisionRun(artifactID, userID uuid.UUID, comment string) (*models.GenerationRun, error) {
	if s.generationService == nil {
		return nil, errors.New("generation service unavailable")
	}
	return s.generationService.CreateRevisionRunFromArtifact(artifactID, userID, comment)
}

// DownloadArtifact returns artifact content as a downloadable attachment payload.
func (s *Service) DownloadArtifact(ctx context.Context, artifactID, userID uuid.UUID) (string, string, []byte, error) {
	artifact, err := s.GetArtifact(artifactID, userID)
	if err != nil {
		return "", "", nil, err
	}

	contentType := artifactContentType(artifact)
	filename := buildArtifactFilename(artifact)

	switch {
	case strings.TrimSpace(artifact.InlineContent) != "":
		return filename, contentType, []byte(artifact.InlineContent), nil
	case strings.TrimSpace(artifact.ObjectKey) != "":
		if s.s3 == nil {
			return "", "", nil, ErrArtifactContentMissing
		}
		reader, err := s.s3.Download(ctx, artifact.ObjectKey)
		if err != nil {
			return "", "", nil, err
		}
		defer reader.Close()
		body, err := io.ReadAll(reader)
		if err != nil {
			return "", "", nil, err
		}
		return filename, contentType, body, nil
	default:
		return "", "", nil, ErrArtifactContentMissing
	}
}

// GetArtifactReport synthesizes a generation provenance report for an artifact.
func (s *Service) GetArtifactReport(artifactID, userID uuid.UUID) (*ArtifactReportResponse, error) {
	artifact, err := s.GetArtifact(artifactID, userID)
	if err != nil {
		return nil, err
	}

	run, err := s.loadRunForReport(artifact.GenerationRunID)
	if err != nil {
		return nil, err
	}

	contextItems, err := s.listContextItems(run.ID)
	if err != nil {
		return nil, err
	}

	requestConfig, _ := parseJSONStringMap(run.RequestConfig)
	contextPlan, _ := parseJSONStringMap(run.ContextPlan)

	dataSources := buildReportDataSources(artifact, run, contextItems, requestConfig, contextPlan)
	evidenceCoverage := buildEvidenceCoverage(contextItems)
	workflowSteps := buildWorkflowSteps(contextPlan)
	reportMarkdown := buildArtifactReportMarkdown(artifact, run, contextItems, requestConfig, contextPlan, dataSources, evidenceCoverage, workflowSteps)

	contextSummaries := make([]ArtifactReportContextItem, 0, len(contextItems))
	for i := range contextItems {
		item := contextItems[i]
		contextSummaries = append(contextSummaries, ArtifactReportContextItem{
			SourceType: item.SourceType,
			SourceKey:  item.SourceKey,
			Title:      item.Title,
			Score:      item.Score,
			OrderNo:    item.OrderNo,
		})
	}

	var parentArtifactID *string
	if artifact.ParentArtifactID != nil {
		value := artifact.ParentArtifactID.String()
		parentArtifactID = &value
	}

	return &ArtifactReportResponse{
		ArtifactID:       artifact.ID.String(),
		GenerationRunID:  artifact.GenerationRunID.String(),
		Filename:         buildArtifactReportFilename(artifact),
		Markdown:         reportMarkdown,
		DataSources:      dataSources,
		ContextItems:     contextSummaries,
		EvidenceCoverage: evidenceCoverage,
		WorkflowSteps:    workflowSteps,
		GeneratedAt:      time.Now().UTC(),
		ParentArtifactID: parentArtifactID,
		VersionNo:        artifact.VersionNo,
	}, nil
}

// DownloadArtifactReport renders the report as a markdown attachment payload.
func (s *Service) DownloadArtifactReport(artifactID, userID uuid.UUID) (string, string, []byte, error) {
	report, err := s.GetArtifactReport(artifactID, userID)
	if err != nil {
		return "", "", nil, err
	}
	return report.Filename, "text/markdown; charset=utf-8", []byte(report.Markdown), nil
}

func (s *Service) getArtifactWithRelations(artifactID uuid.UUID) (*models.GenerationArtifact, error) {
	var artifact models.GenerationArtifact
	if err := s.db.
		Preload("GenerationRun").
		Preload("GenerationRun.DiagramSet").
		Preload("GenerationRun.DiagramSetVersion").
		Preload("GenerationRun.SourceJob").
		First(&artifact, "id = ?", artifactID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrArtifactNotFound
		}
		return nil, err
	}

	return &artifact, nil
}

func (s *Service) findProjectForRead(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrArtifactProjectNotFound
		}
		return nil, err
	}
	if !access.CanRead(userID, &project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrArtifactNotAuthorized
	}
	return &project, nil
}

func (s *Service) loadRunForReport(runID uuid.UUID) (*models.GenerationRun, error) {
	var run models.GenerationRun
	if err := s.db.
		Preload("DiagramSet").
		Preload("DiagramSetVersion").
		Preload("SourceJob").
		First(&run, "id = ?", runID).Error; err != nil {
		return nil, err
	}
	return &run, nil
}

func (s *Service) listContextItems(runID uuid.UUID) ([]models.GenerationContextItem, error) {
	var items []models.GenerationContextItem
	if err := s.db.
		Where("generation_run_id = ?", runID).
		Order("order_no ASC, created_at ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func artifactContentType(artifact *models.GenerationArtifact) string {
	switch strings.ToLower(strings.TrimSpace(artifact.ArtifactType)) {
	case "markdown", "document":
		return "text/markdown; charset=utf-8"
	case "diagram":
		if strings.EqualFold(strings.TrimSpace(artifact.Engine), "mermaid") {
			return "text/plain; charset=utf-8"
		}
	}
	return "text/plain; charset=utf-8"
}

func buildArtifactFilename(artifact *models.GenerationArtifact) string {
	base := sanitizeFilename(artifact.Title)
	if base == "" {
		base = "artifact"
	}
	return fmt.Sprintf("%s-v%d%s", base, artifact.VersionNo, artifactFileExtension(artifact))
}

func buildArtifactReportFilename(artifact *models.GenerationArtifact) string {
	base := sanitizeFilename(artifact.Title)
	if base == "" {
		base = "artifact"
	}
	return fmt.Sprintf("%s-v%d-generation-report.md", base, artifact.VersionNo)
}

func artifactFileExtension(artifact *models.GenerationArtifact) string {
	switch {
	case strings.EqualFold(strings.TrimSpace(artifact.Engine), "markdown"):
		return ".md"
	case strings.EqualFold(strings.TrimSpace(artifact.Engine), "mermaid"):
		return ".mmd"
	case strings.EqualFold(strings.TrimSpace(artifact.ArtifactType), "markdown"):
		return ".md"
	default:
		return ".txt"
	}
}

var filenameSanitizer = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)
var filenameDashCollapser = regexp.MustCompile(`-+`)

func sanitizeFilename(input string) string {
	normalized := strings.TrimSpace(strings.ToLower(input))
	normalized = strings.ReplaceAll(normalized, " ", "-")
	normalized = filenameSanitizer.ReplaceAllString(normalized, "-")
	normalized = filenameDashCollapser.ReplaceAllString(normalized, "-")
	normalized = strings.Trim(normalized, "-.")
	if normalized == "" {
		return "artifact"
	}
	return normalized
}

func parseJSONStringMap(raw string) (map[string]any, error) {
	if strings.TrimSpace(raw) == "" {
		return map[string]any{}, nil
	}
	decoded := make(map[string]any)
	if err := json.Unmarshal([]byte(raw), &decoded); err != nil {
		return nil, err
	}
	return decoded, nil
}

func buildReportDataSources(
	artifact *models.GenerationArtifact,
	run *models.GenerationRun,
	contextItems []models.GenerationContextItem,
	requestConfig map[string]any,
	contextPlan map[string]any,
) []ArtifactReportDataSource {
	sources := []ArtifactReportDataSource{
		{
			Key:         "diagram_set_version",
			Label:       "Diagram Set Version",
			Description: fmt.Sprintf("%s v%d", run.DiagramSet.Name, run.DiagramSetVersion.VersionNo),
		},
		{
			Key:         "request_config",
			Label:       "Generation Request",
			Description: describeRequestConfig(requestConfig),
		},
	}

	if run.SourceJob != nil {
		sources = append(sources, ArtifactReportDataSource{
			Key:         "source_analysis_job",
			Label:       "Source Analysis Job",
			Description: fmt.Sprintf("job=%s language=%s fingerprint=%s", run.SourceJob.ID, run.SourceJob.Language, run.SourceFingerprint),
		})
	}

	if asBool(contextPlan["insight_snapshot_available"]) {
		sources = append(sources, ArtifactReportDataSource{
			Key:         "graph_insight_snapshot",
			Label:       "Graph Insight Snapshot",
			Description: fmt.Sprintf("version=%s", asString(contextPlan["insight_snapshot_version"])),
		})
	}

	if artifact.ParentArtifactID != nil {
		sources = append(sources, ArtifactReportDataSource{
			Key:         "revision_parent_artifact",
			Label:       "Revision Parent Artifact",
			Description: fmt.Sprintf("parent_artifact_id=%s", artifact.ParentArtifactID.String()),
		})
	}

	seen := make(map[string]struct{})
	for i := range contextItems {
		item := &contextItems[i]
		if item.SourceType == "source_file_excerpt" {
			continue
		}
		key := "context_item:" + item.SourceType
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		description := item.Title
		if description == "" {
			description = item.SourceKey
		}
		sources = append(sources, ArtifactReportDataSource{
			Key:         key,
			Label:       humanizeSourceType(item.SourceType),
			Description: description,
		})
	}

	evidenceCoverage := buildEvidenceCoverage(contextItems)
	if evidenceCoverage.Enabled {
		sources = append(sources, ArtifactReportDataSource{
			Key:         "retrieved_source_evidence",
			Label:       "Retrieved Source Evidence",
			Description: fmt.Sprintf("%d snippets from %d files", evidenceCoverage.SnippetCount, len(evidenceCoverage.Files)),
		})
	}

	sort.SliceStable(sources, func(i, j int) bool {
		return sources[i].Label < sources[j].Label
	})

	return sources
}

func buildArtifactReportMarkdown(
	artifact *models.GenerationArtifact,
	run *models.GenerationRun,
	contextItems []models.GenerationContextItem,
	requestConfig map[string]any,
	contextPlan map[string]any,
	dataSources []ArtifactReportDataSource,
	evidenceCoverage ArtifactReportEvidenceCoverage,
	workflowSteps []ArtifactReportWorkflowStep,
) string {
	var b bytes.Buffer
	fmt.Fprintf(&b, "# Generation Report: %s\n\n", artifact.Title)
	b.WriteString("## Artifact\n\n")
	fmt.Fprintf(&b, "- Artifact ID: `%s`\n", artifact.ID)
	fmt.Fprintf(&b, "- Generation Run ID: `%s`\n", artifact.GenerationRunID)
	fmt.Fprintf(&b, "- Artifact Version: `v%d`\n", artifact.VersionNo)
	fmt.Fprintf(&b, "- Artifact Status: `%s`\n", artifact.Status)
	fmt.Fprintf(&b, "- Artifact Engine: `%s`\n", artifact.Engine)
	if artifact.ParentArtifactID != nil {
		fmt.Fprintf(&b, "- Parent Artifact ID: `%s`\n", artifact.ParentArtifactID.String())
	}
	b.WriteString("\n## Generation Run\n\n")
	fmt.Fprintf(&b, "- Run Status: `%s`\n", run.Status)
	fmt.Fprintf(&b, "- Mode: `%s`\n", run.Mode)
	fmt.Fprintf(&b, "- Target Kind: `%s`\n", run.TargetKind)
	fmt.Fprintf(&b, "- Output Language: `%s`\n", run.OutputLanguage)
	fmt.Fprintf(&b, "- Model Provider: `%s`\n", fallbackString(run.ModelProvider, "n/a"))
	fmt.Fprintf(&b, "- Model Name: `%s`\n", fallbackString(run.ModelName, "n/a"))
	fmt.Fprintf(&b, "- Source Fingerprint: `%s`\n", fallbackString(run.SourceFingerprint, "n/a"))
	b.WriteString("\n## Data Sources Used\n\n")
	for _, source := range dataSources {
		fmt.Fprintf(&b, "- `%s`: %s", source.Key, source.Label)
		if strings.TrimSpace(source.Description) != "" {
			fmt.Fprintf(&b, " (%s)", source.Description)
		}
		b.WriteString("\n")
	}

	b.WriteString("\n## Request Inputs\n\n")
	fmt.Fprintf(&b, "- Goal: %s\n", fallbackString(asString(requestConfig["goal"]), "n/a"))
	fmt.Fprintf(&b, "- Scope Notes: %s\n", fallbackString(asString(requestConfig["scope_notes"]), "n/a"))
	if revisionComment := strings.TrimSpace(asString(requestConfig["revision_comment"])); revisionComment != "" {
		fmt.Fprintf(&b, "- Revision Comment: %s\n", revisionComment)
	}

	b.WriteString("\n## Template Basis\n\n")
	slug := ""
	if run.DiagramSet.Slug != nil {
		slug = *run.DiagramSet.Slug
	}
	fmt.Fprintf(&b, "- Diagram Set: `%s`\n", run.DiagramSet.Name)
	fmt.Fprintf(&b, "- Diagram Set Slug: `%s`\n", slug)
	fmt.Fprintf(&b, "- Diagram Set Version: `%d`\n", run.DiagramSetVersion.VersionNo)
	if strings.TrimSpace(run.DiagramSetVersion.Title) != "" {
		fmt.Fprintf(&b, "- Diagram Set Version Title: `%s`\n", run.DiagramSetVersion.Title)
	}

	b.WriteString("\n## Source Analysis Basis\n\n")
	if run.SourceJob != nil {
		fmt.Fprintf(&b, "- Source Job ID: `%s`\n", run.SourceJob.ID)
		fmt.Fprintf(&b, "- Source Job Status: `%s`\n", run.SourceJob.Status)
		fmt.Fprintf(&b, "- Source Language: `%s`\n", run.SourceJob.Language)
		fmt.Fprintf(&b, "- Source Commit Hash: `%s`\n", fallbackString(run.SourceJob.CommitHash, "n/a"))
		fmt.Fprintf(&b, "- Analyzer Version: `%s`\n", fallbackString(run.SourceJob.AnalyzerVersion, "n/a"))
	}
	fmt.Fprintf(&b, "- Graph Insight Snapshot Available: `%t`\n", asBool(contextPlan["insight_snapshot_available"]))
	if version := strings.TrimSpace(asString(contextPlan["insight_snapshot_version"])); version != "" {
		fmt.Fprintf(&b, "- Graph Insight Snapshot Version: `%s`\n", version)
	}
	fmt.Fprintf(&b, "- Retrieved Evidence Enabled: `%t`\n", asBool(contextPlan["retrieval_evidence_enabled"]))
	fmt.Fprintf(&b, "- Retrieved Evidence Snippet Count: `%d`\n", asInt(contextPlan["retrieval_evidence_count"]))

	b.WriteString("\n## Persisted Context Items\n\n")
	if len(contextItems) == 0 {
		b.WriteString("- None\n")
	} else {
		for i := range contextItems {
			item := &contextItems[i]
			fmt.Fprintf(&b, "- `%s` · `%s`", item.SourceType, item.SourceKey)
			if strings.TrimSpace(item.Title) != "" {
				fmt.Fprintf(&b, " · %s", item.Title)
			}
			if item.Score != nil {
				fmt.Fprintf(&b, " · score=%.4f", *item.Score)
			}
			b.WriteString("\n")
		}
	}

	b.WriteString("\n## Workflow Steps\n\n")
	if len(workflowSteps) == 0 {
		b.WriteString("- No structured workflow steps were persisted for this run.\n")
	} else {
		for _, step := range workflowSteps {
			fmt.Fprintf(&b, "- `%s`: %s · status=`%s` · duration=`%dms`", step.Key, step.Label, step.Status, step.DurationMS)
			if step.StartedAt != nil {
				fmt.Fprintf(&b, " · started=`%s`", step.StartedAt.UTC().Format(time.RFC3339))
			}
			if step.CompletedAt != nil {
				fmt.Fprintf(&b, " · completed=`%s`", step.CompletedAt.UTC().Format(time.RFC3339))
			}
			if strings.TrimSpace(step.Error) != "" {
				fmt.Fprintf(&b, " · error=%s", step.Error)
			}
			b.WriteString("\n")
		}
	}

	b.WriteString("\n## Evidence Coverage\n\n")
	if !evidenceCoverage.Enabled {
		b.WriteString("- No retrieved source evidence was persisted for this run.\n")
	} else {
		fmt.Fprintf(&b, "- Candidate Hits Considered: `%d`\n", evidenceCoverage.CandidateHits)
		fmt.Fprintf(&b, "- Evidence Snippets Selected: `%d`\n", evidenceCoverage.SnippetCount)
		for _, file := range evidenceCoverage.Files {
			fmt.Fprintf(&b, "\n### `%s`\n\n", file.FilePath)
			if strings.TrimSpace(file.Reason) != "" {
				fmt.Fprintf(&b, "- Reason: %s\n", file.Reason)
			}
			if file.Score != nil {
				fmt.Fprintf(&b, "- Score: `%.4f`\n", *file.Score)
			}
			if len(file.SourceKinds) > 0 {
				fmt.Fprintf(&b, "- Source Kinds: `%s`\n", strings.Join(file.SourceKinds, "`, `"))
			}
			if file.StartLine > 0 && file.EndLine >= file.StartLine {
				fmt.Fprintf(&b, "- Lines: `%d-%d`\n", file.StartLine, file.EndLine)
			}
		}
	}

	return b.String()
}

func buildWorkflowSteps(contextPlan map[string]any) []ArtifactReportWorkflowStep {
	rawItems, ok := contextPlan["workflow_steps"].([]any)
	if !ok || len(rawItems) == 0 {
		return nil
	}

	steps := make([]ArtifactReportWorkflowStep, 0, len(rawItems))
	for _, rawItem := range rawItems {
		payload, ok := rawItem.(map[string]any)
		if !ok {
			continue
		}
		step := ArtifactReportWorkflowStep{
			Key:        asString(payload["key"]),
			Label:      asString(payload["label"]),
			Status:     asString(payload["status"]),
			DurationMS: asInt64(payload["duration_ms"]),
			Error:      asString(payload["error"]),
		}
		if meta, ok := payload["meta"].(map[string]any); ok && len(meta) > 0 {
			step.Meta = meta
		}
		if startedAt := parseReportTimestamp(payload["started_at"]); startedAt != nil {
			step.StartedAt = startedAt
		}
		if completedAt := parseReportTimestamp(payload["completed_at"]); completedAt != nil {
			step.CompletedAt = completedAt
		}
		steps = append(steps, step)
	}
	return steps
}

func describeRequestConfig(requestConfig map[string]any) string {
	parts := make([]string, 0, 3)
	if goal := strings.TrimSpace(asString(requestConfig["goal"])); goal != "" {
		parts = append(parts, "goal="+goal)
	}
	if scope := strings.TrimSpace(asString(requestConfig["scope_notes"])); scope != "" {
		parts = append(parts, "scope="+scope)
	}
	if revision := strings.TrimSpace(asString(requestConfig["revision_comment"])); revision != "" {
		parts = append(parts, "revision="+revision)
	}
	if len(parts) == 0 {
		return "stored request configuration"
	}
	return strings.Join(parts, "; ")
}

func asString(value any) string {
	switch typed := value.(type) {
	case string:
		return typed
	default:
		return ""
	}
}

func asBool(value any) bool {
	switch typed := value.(type) {
	case bool:
		return typed
	default:
		return false
	}
}

func asInt(value any) int {
	switch typed := value.(type) {
	case int:
		return typed
	case int32:
		return int(typed)
	case int64:
		return int(typed)
	case float64:
		return int(typed)
	default:
		return 0
	}
}

func asInt64(value any) int64 {
	switch typed := value.(type) {
	case int:
		return int64(typed)
	case int32:
		return int64(typed)
	case int64:
		return typed
	case float64:
		return int64(typed)
	default:
		return 0
	}
}

func parseReportTimestamp(value any) *time.Time {
	raw := strings.TrimSpace(asString(value))
	if raw == "" {
		return nil
	}
	parsed, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil {
		return nil
	}
	parsed = parsed.UTC()
	return &parsed
}

func fallbackString(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}

func humanizeSourceType(sourceType string) string {
	switch sourceType {
	case "request_config":
		return "Request Configuration"
	case "analysis_job":
		return "Source Analysis Job"
	case "graph_insights_summary":
		return "Graph Insight Summary"
	case "graph_hotspots":
		return "Graph Hotspots"
	case "retrieval_bundle":
		return "Retrieved Evidence Bundle"
	case "source_file_excerpt":
		return "Source File Excerpt"
	default:
		return strings.ReplaceAll(sourceType, "_", " ")
	}
}

func buildEvidenceCoverage(contextItems []models.GenerationContextItem) ArtifactReportEvidenceCoverage {
	coverage := ArtifactReportEvidenceCoverage{
		Files: make([]ArtifactReportEvidenceFile, 0),
	}

	for i := range contextItems {
		item := &contextItems[i]
		switch item.SourceType {
		case "retrieval_bundle":
			payload, err := parseJSONStringMap(item.Payload)
			if err != nil {
				continue
			}
			coverage.Enabled = true
			coverage.CandidateHits = asInt(payload["candidate_hits"])
			if count := asInt(payload["snippet_count"]); count > coverage.SnippetCount {
				coverage.SnippetCount = count
			}
		case "source_file_excerpt":
			payload, err := parseJSONStringMap(item.Payload)
			if err != nil {
				continue
			}
			coverage.Enabled = true
			file := ArtifactReportEvidenceFile{
				FilePath:    fallbackString(asString(payload["file_path"]), item.SourceKey),
				Title:       asString(payload["title"]),
				Reason:      asString(payload["reason"]),
				StartLine:   asInt(payload["start_line"]),
				EndLine:     asInt(payload["end_line"]),
				SourceKinds: asStringSlice(payload["source_kinds"]),
				Excerpt:     asString(payload["excerpt"]),
			}
			if item.Score != nil {
				score := *item.Score
				file.Score = &score
			}
			if truncated, ok := payload["truncated"].(bool); ok {
				file.IsTruncated = truncated
			}
			coverage.Files = append(coverage.Files, file)
		}
	}

	if coverage.SnippetCount == 0 {
		coverage.SnippetCount = len(coverage.Files)
	}

	return coverage
}

func asStringSlice(value any) []string {
	switch typed := value.(type) {
	case []string:
		return typed
	case []any:
		items := make([]string, 0, len(typed))
		for _, item := range typed {
			if text := strings.TrimSpace(asString(item)); text != "" {
				items = append(items, text)
			}
		}
		return items
	default:
		return nil
	}
}

func (s *Service) findProjectForWrite(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrArtifactProjectNotFound
		}
		return nil, err
	}
	if project.OwnerID != userID {
		return nil, ErrArtifactNotAuthorized
	}
	return &project, nil
}
