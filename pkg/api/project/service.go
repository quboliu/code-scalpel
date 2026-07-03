package project

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"sort"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

var (
	ErrProjectNotFound           = errors.New("project not found")
	ErrNotAuthorized             = errors.New("not authorized to access this project")
	ErrSourceURLRequired         = errors.New("source_url is required for git_url projects")
	ErrSourceImportUnavailable   = errors.New("source import is unavailable")
	ErrSourceArchiveImportFailed = errors.New("source archive import failed")
)

// Service handles project business logic.
type Service struct {
	db             *gorm.DB
	sourceImporter SourceImporter
}

type ListProjectsQuery struct {
	Page          int
	PageSize      int
	IncludePublic bool
	Q             string
	Language      string
	Visibility    string
	SourceType    string
	Status        string
	Framework     string
	Host          string
	MinEntities   int
	MaxEntities   int
	HasTests      *bool
	Sort          string
}

// NewService creates a new project service.
func NewService(db *gorm.DB, importers ...SourceImporter) *Service {
	var importer SourceImporter
	if len(importers) > 0 {
		importer = importers[0]
	}
	return &Service{db: db, sourceImporter: importer}
}

// SourceImportError wraps failures that happen after the project row has been
// accepted and while fetching or storing the remote source archive.
type SourceImportError struct {
	Err error
}

func (e *SourceImportError) Error() string {
	return ErrSourceArchiveImportFailed.Error() + ": " + e.Err.Error()
}

func (e *SourceImportError) Unwrap() error {
	return e.Err
}

// Create creates a new project.
func (s *Service) Create(ownerID uuid.UUID, req CreateProjectRequest) (*models.Project, error) {
	return s.CreateWithContext(context.Background(), ownerID, req)
}

// CreateWithContext creates a new project and, for GitHub sources, imports the
// repository archive into the canonical S3 source object before returning.
func (s *Service) CreateWithContext(ctx context.Context, ownerID uuid.UUID, req CreateProjectRequest) (*models.Project, error) {
	sourceType := models.SourceType(req.SourceType)
	sourceURL := strings.TrimSpace(req.SourceURL)
	if sourceType == models.SourceTypeGitURL && sourceURL == "" {
		return nil, ErrSourceURLRequired
	}
	if sourceType != models.SourceTypeGitURL {
		sourceURL = ""
	}

	project := models.Project{
		OwnerID:     ownerID,
		Name:        req.Name,
		Description: req.Description,
		Visibility:  models.Visibility(req.Visibility),
		SourceType:  sourceType,
		SourceURL:   sourceURL,
		Language:    req.Language,
	}

	if err := s.db.Create(&project).Error; err != nil {
		return nil, err
	}

	if project.SourceType == models.SourceTypeGitURL {
		if s.sourceImporter == nil {
			_ = s.db.Delete(&project).Error
			return nil, ErrSourceImportUnavailable
		}
		if err := s.sourceImporter.ImportSource(ctx, project.ID, project.SourceURL); err != nil {
			_ = s.db.Delete(&project).Error
			return nil, &SourceImportError{Err: err}
		}
	}

	return &project, nil
}

// GetByID retrieves a project by ID.
func (s *Service) GetByID(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Check access: user must be owner or project must be public.
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}

	return &project, nil
}

// List retrieves projects for a user. Backward-compatible wrapper over
// ListWithQuery with no text search.
func (s *Service) List(userID uuid.UUID, page, pageSize int, includePublic bool) ([]models.Project, int64, error) {
	return s.ListWithQuery(userID, page, pageSize, includePublic, "")
}

// ListWithQuery retrieves projects for a user with an optional name search.
// q 非空时按名称模糊匹配（大小写不敏感），用于 @codeset 候选浮层（ADR 0015 §A.3）。
// owner-scope 语义不变：includePublic=false 只返回 owner 自有（Fork-first 默认）。
func (s *Service) ListWithQuery(userID uuid.UUID, page, pageSize int, includePublic bool, q string) ([]models.Project, int64, error) {
	items, total, err := s.ListWithFilter(userID, ListProjectsQuery{
		Page:          page,
		PageSize:      pageSize,
		IncludePublic: includePublic,
		Q:             q,
	})
	if err != nil {
		return nil, 0, err
	}
	projects := make([]models.Project, len(items))
	for i := range items {
		projects[i] = items[i].Project
	}
	return projects, total, nil
}

func (s *Service) ListWithFilter(userID uuid.UUID, filter ListProjectsQuery) ([]ProjectListItem, int64, error) {
	var projects []models.Project

	query := s.db.Model(&models.Project{})

	// Owner-scoped visibility (Fork-first): own assets, plus public ones when asked.
	if filter.IncludePublic {
		clause, args := assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Clause()
		query = query.Where(clause, args...)
	} else {
		clause, args := assets.Scope("").Own(userID).Clause()
		query = query.Where(clause, args...)
	}

	if q := strings.TrimSpace(filter.Q); q != "" {
		query = query.Where("LOWER(name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}
	if values := parseCSVSet(filter.Visibility); len(values) > 0 {
		query = query.Where("visibility IN ?", values)
	}
	if values := parseCSVSet(filter.SourceType); len(values) > 0 {
		query = query.Where("source_type IN ?", values)
	}

	if err := query.Find(&projects).Error; err != nil {
		return nil, 0, err
	}

	metadata, err := s.loadProjectListMetadata(projects)
	if err != nil {
		return nil, 0, err
	}
	items := make([]ProjectListItem, 0, len(projects))
	for _, project := range projects {
		meta := metadata[project.ID]
		if meta.AnalysisStatus == "" {
			meta.AnalysisStatus = "none"
		}
		if meta.Host == "" {
			meta.Host = hostFromSourceURL(project.SourceURL)
		}
		if !projectMatchesListFilter(project, meta, filter) {
			continue
		}
		items = append(items, ProjectListItem{Project: project, Metadata: meta})
	}
	sortProjectListItems(items, filter.Sort)

	total := int64(len(items))
	page := filter.Page
	if page < 1 {
		page = 1
	}
	pageSize := filter.PageSize
	if pageSize < 1 {
		pageSize = 20
	}
	start := (page - 1) * pageSize
	if start >= len(items) {
		return []ProjectListItem{}, total, nil
	}
	end := start + pageSize
	if end > len(items) {
		end = len(items)
	}
	return items[start:end], total, nil
}

func (s *Service) loadProjectListMetadata(projects []models.Project) (map[uuid.UUID]ProjectListMetadata, error) {
	result := make(map[uuid.UUID]ProjectListMetadata, len(projects))
	if len(projects) == 0 {
		return result, nil
	}
	ids := make([]uuid.UUID, 0, len(projects))
	for _, project := range projects {
		ids = append(ids, project.ID)
		result[project.ID] = ProjectListMetadata{
			AnalysisStatus: "none",
			Languages:      map[string]int{},
			Frameworks:     []ProjectFrameworkResponse{},
			Host:           hostFromSourceURL(project.SourceURL),
		}
	}
	if err := s.addJobMetadata(result, ids); err != nil {
		return nil, err
	}
	if err := s.addFingerprintMetadata(result, ids); err != nil {
		return nil, err
	}
	if err := s.addInsightMetadata(result, ids); err != nil {
		return nil, err
	}
	for id, meta := range result {
		if meta.Stats.Files == 0 && meta.FileCount > 0 {
			meta.Stats.Files = meta.FileCount
		}
		if meta.Stats.EntitiesTotal == 0 {
			meta.Stats.EntitiesTotal = entityTotal(meta.Stats)
		}
		result[id] = meta
	}
	return result, nil
}

func (s *Service) addJobMetadata(result map[uuid.UUID]ProjectListMetadata, ids []uuid.UUID) error {
	var jobs []models.Job
	err := s.db.
		Where("project_id IN ? AND job_type = ?", ids, models.JobTypeCodeAnalysis).
		Order("project_id ASC, created_at DESC, updated_at DESC").
		Find(&jobs).Error
	if err != nil {
		if isOptionalListMetadataError(err) {
			return nil
		}
		return err
	}
	seen := map[uuid.UUID]bool{}
	for _, job := range jobs {
		if seen[job.ProjectID] {
			continue
		}
		seen[job.ProjectID] = true
		meta := result[job.ProjectID]
		meta.AnalysisStatus = analysisStatusFromJob(job.Status)
		if job.Status == models.JobStatusSuccess && job.CompletedAt != nil {
			t := job.CompletedAt.UTC()
			meta.AnalyzedAt = &t
		}
		result[job.ProjectID] = meta
	}
	return nil
}

func (s *Service) addFingerprintMetadata(result map[uuid.UUID]ProjectListMetadata, ids []uuid.UUID) error {
	var rows []models.ProjectFileFingerprint
	err := s.db.
		Select("project_id", "file_path", "language").
		Where("project_id IN ?", ids).
		Find(&rows).Error
	if err != nil {
		if isOptionalListMetadataError(err) {
			return nil
		}
		return err
	}
	for _, row := range rows {
		meta := result[row.ProjectID]
		if meta.Languages == nil {
			meta.Languages = map[string]int{}
		}
		lang := strings.TrimSpace(strings.ToLower(row.Language))
		if lang != "" {
			meta.Languages[lang]++
		}
		meta.FileCount++
		if isTestFilePath(row.FilePath) {
			meta.TestFileCount++
			meta.HasTests = true
		}
		result[row.ProjectID] = meta
	}
	return nil
}

func (s *Service) addInsightMetadata(result map[uuid.UUID]ProjectListMetadata, ids []uuid.UUID) error {
	var snapshots []models.GraphInsightSnapshot
	err := s.db.
		Where("project_id IN ?", ids).
		Order("project_id ASC, built_at DESC, updated_at DESC").
		Find(&snapshots).Error
	if err != nil {
		if isOptionalListMetadataError(err) {
			return nil
		}
		return err
	}
	seen := map[uuid.UUID]bool{}
	for _, snapshot := range snapshots {
		if seen[snapshot.ProjectID] {
			continue
		}
		seen[snapshot.ProjectID] = true
		var payload projectInsightPayload
		if err := json.Unmarshal([]byte(snapshot.Payload), &payload); err != nil {
			continue
		}
		meta := result[snapshot.ProjectID]
		meta.Stats = statsFromInsightSummary(payload.Summary)
		meta.Frameworks = frameworksFromHotLibraries(payload.HotLibraries)
		meta.Architecture = ProjectArchitectureResponse{
			HasCyclicPackages: len(payload.CyclicPackages) > 0,
			CyclicCount:       len(payload.CyclicPackages),
			EntryPointCount:   len(payload.EntryFunctions),
			CrossPackageCalls: sumCrossPackageCalls(payload.CrossPackageCalls),
		}
		result[snapshot.ProjectID] = meta
	}
	return nil
}

func analysisStatusFromJob(status models.JobStatus) string {
	switch status {
	case models.JobStatusPending, models.JobStatusProcessing:
		return "analyzing"
	case models.JobStatusSuccess:
		return "analyzed"
	case models.JobStatusFailed, models.JobStatusTimeout:
		return "failed"
	default:
		return "none"
	}
}

func projectMatchesListFilter(project models.Project, meta ProjectListMetadata, filter ListProjectsQuery) bool {
	if values := parseCSVSet(filter.Language); len(values) > 0 {
		primary := projectResponseLanguage(project.Language, meta.Languages)
		if !stringInSet(primary, values) && !languageMapIntersects(meta.Languages, values) {
			return false
		}
	}
	if values := parseCSVSet(filter.Status); len(values) > 0 && !stringInSet(meta.AnalysisStatus, values) {
		return false
	}
	if values := parseCSVSet(filter.Host); len(values) > 0 && !stringInSet(strings.ToLower(meta.Host), values) {
		return false
	}
	if filter.HasTests != nil && meta.HasTests != *filter.HasTests {
		return false
	}
	if filter.MinEntities > 0 && meta.Stats.EntitiesTotal < filter.MinEntities {
		return false
	}
	if filter.MaxEntities > 0 && meta.Stats.EntitiesTotal > filter.MaxEntities {
		return false
	}
	if values := parseCSVSet(filter.Framework); len(values) > 0 && !frameworksIntersect(meta.Frameworks, values) {
		return false
	}
	return true
}

func sortProjectListItems(items []ProjectListItem, sortKey string) {
	switch strings.TrimSpace(sortKey) {
	case "name":
		sort.SliceStable(items, func(i, j int) bool {
			return strings.ToLower(items[i].Project.Name) < strings.ToLower(items[j].Project.Name)
		})
	case "recent_analyzed":
		sort.SliceStable(items, func(i, j int) bool {
			left, right := items[i].Metadata.AnalyzedAt, items[j].Metadata.AnalyzedAt
			if left == nil || left.IsZero() {
				return false
			}
			if right == nil || right.IsZero() {
				return true
			}
			return left.After(*right)
		})
	case "entities_desc":
		sort.SliceStable(items, func(i, j int) bool {
			if items[i].Metadata.Stats.EntitiesTotal == items[j].Metadata.Stats.EntitiesTotal {
				return strings.ToLower(items[i].Project.Name) < strings.ToLower(items[j].Project.Name)
			}
			return items[i].Metadata.Stats.EntitiesTotal > items[j].Metadata.Stats.EntitiesTotal
		})
	case "loc_desc":
		sort.SliceStable(items, func(i, j int) bool {
			if items[i].Metadata.Stats.Loc == items[j].Metadata.Stats.Loc {
				return strings.ToLower(items[i].Project.Name) < strings.ToLower(items[j].Project.Name)
			}
			return items[i].Metadata.Stats.Loc > items[j].Metadata.Stats.Loc
		})
	default:
		sort.SliceStable(items, func(i, j int) bool {
			if items[i].Project.UpdatedAt.Equal(items[j].Project.UpdatedAt) {
				return items[i].Project.CreatedAt.After(items[j].Project.CreatedAt)
			}
			return items[i].Project.UpdatedAt.After(items[j].Project.UpdatedAt)
		})
	}
}

type projectInsightPayload struct {
	Summary struct {
		EntitiesTotal int `json:"entities_total"`
		Functions     int `json:"functions"`
		Methods       int `json:"methods"`
		Classes       int `json:"classes"`
		Structs       int `json:"structs"`
		Interfaces    int `json:"interfaces"`
		Enums         int `json:"enums"`
		TypeAliases   int `json:"type_aliases"`
		Fields        int `json:"fields"`
		Files         int `json:"files"`
		Packages      int `json:"packages"`
		Calls         int `json:"calls"`
		Loc           int `json:"loc"`
	} `json:"summary"`
	HotLibraries []struct {
		Name        string `json:"name"`
		EntityCount int    `json:"entity_count"`
	} `json:"hot_libraries"`
	CrossPackageCalls []struct {
		Calls int `json:"calls"`
	} `json:"cross_package_calls"`
	EntryFunctions []json.RawMessage `json:"entry_functions"`
	CyclicPackages []json.RawMessage `json:"cyclic_packages"`
}

func statsFromInsightSummary(summary struct {
	EntitiesTotal int `json:"entities_total"`
	Functions     int `json:"functions"`
	Methods       int `json:"methods"`
	Classes       int `json:"classes"`
	Structs       int `json:"structs"`
	Interfaces    int `json:"interfaces"`
	Enums         int `json:"enums"`
	TypeAliases   int `json:"type_aliases"`
	Fields        int `json:"fields"`
	Files         int `json:"files"`
	Packages      int `json:"packages"`
	Calls         int `json:"calls"`
	Loc           int `json:"loc"`
}) ProjectStatsResponse {
	stats := ProjectStatsResponse{
		EntitiesTotal: summary.EntitiesTotal,
		Functions:     summary.Functions,
		Methods:       summary.Methods,
		Classes:       summary.Classes,
		Structs:       summary.Structs,
		Interfaces:    summary.Interfaces,
		Enums:         summary.Enums,
		TypeAliases:   summary.TypeAliases,
		Fields:        summary.Fields,
		Files:         summary.Files,
		Packages:      summary.Packages,
		Calls:         summary.Calls,
		Loc:           summary.Loc,
	}
	if stats.EntitiesTotal == 0 {
		stats.EntitiesTotal = entityTotal(stats)
	}
	return stats
}

func entityTotal(stats ProjectStatsResponse) int {
	return stats.Functions + stats.Methods + stats.Classes + stats.Structs +
		stats.Interfaces + stats.Enums + stats.TypeAliases + stats.Fields +
		stats.Files + stats.Packages
}

func frameworksFromHotLibraries(items []struct {
	Name        string `json:"name"`
	EntityCount int    `json:"entity_count"`
}) []ProjectFrameworkResponse {
	out := make([]ProjectFrameworkResponse, 0, len(items))
	for _, item := range items {
		name := strings.TrimSpace(item.Name)
		if name == "" {
			continue
		}
		out = append(out, ProjectFrameworkResponse{Name: name, EntityCount: item.EntityCount})
	}
	return out
}

func sumCrossPackageCalls(items []struct {
	Calls int `json:"calls"`
}) int {
	total := 0
	for _, item := range items {
		total += item.Calls
	}
	return total
}

func parseCSVSet(value string) []string {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	values := make([]string, 0, len(parts))
	for _, part := range parts {
		v := strings.ToLower(strings.TrimSpace(part))
		if v != "" {
			values = append(values, v)
		}
	}
	return values
}

func stringInSet(value string, set []string) bool {
	for _, item := range set {
		if value == item {
			return true
		}
	}
	return false
}

func languageMapIntersects(languages map[string]int, set []string) bool {
	for language, count := range languages {
		if count > 0 && stringInSet(strings.ToLower(language), set) {
			return true
		}
	}
	return false
}

func frameworksIntersect(frameworks []ProjectFrameworkResponse, set []string) bool {
	for _, framework := range frameworks {
		if stringInSet(strings.ToLower(strings.TrimSpace(framework.Name)), set) {
			return true
		}
	}
	return false
}

func isTestFilePath(path string) bool {
	normalized := strings.ToLower(strings.ReplaceAll(path, "\\", "/"))
	baseParts := strings.Split(normalized, "/")
	base := baseParts[len(baseParts)-1]
	return strings.Contains(normalized, "/test/") ||
		strings.Contains(normalized, "/tests/") ||
		strings.Contains(normalized, "/__tests__/") ||
		strings.HasPrefix(normalized, "test/") ||
		strings.HasPrefix(normalized, "tests/") ||
		strings.HasPrefix(normalized, "__tests__/") ||
		strings.Contains(base, "_test.") ||
		strings.Contains(base, ".test.") ||
		strings.Contains(base, ".spec.")
}

func hostFromSourceURL(sourceURL string) string {
	raw := strings.TrimSpace(sourceURL)
	if raw == "" {
		return ""
	}
	if strings.HasPrefix(raw, "git@") {
		rest := strings.TrimPrefix(raw, "git@")
		if idx := strings.IndexAny(rest, ":/"); idx > 0 {
			return strings.ToLower(rest[:idx])
		}
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Hostname() == "" {
		parsed, err = url.Parse("https://" + raw)
	}
	if err != nil {
		return ""
	}
	return strings.ToLower(parsed.Hostname())
}

func isOptionalListMetadataError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "no such table") ||
		strings.Contains(msg, "no such column") ||
		strings.Contains(msg, "does not exist")
}

// Update updates a project.
func (s *Service) Update(projectID, userID uuid.UUID, req UpdateProjectRequest) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Check ownership.
	if !assets.CanMutate(userID, project.OwnerID) {
		return nil, ErrNotAuthorized
	}

	// Apply updates
	updates := make(map[string]interface{})
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Visibility != nil {
		updates["visibility"] = *req.Visibility
	}

	if len(updates) > 0 {
		if err := s.db.Model(&project).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	// Reload project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}

	return &project, nil
}

// Delete soft-deletes a project.
func (s *Service) Delete(projectID, userID uuid.UUID) error {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrProjectNotFound
		}
		return err
	}

	// Check ownership.
	if !assets.CanMutate(userID, project.OwnerID) {
		return ErrNotAuthorized
	}

	return s.db.Delete(&project).Error
}
