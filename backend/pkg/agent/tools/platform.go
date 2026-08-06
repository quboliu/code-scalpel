package tools

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

// --- ListProjectsTool ---

// ListProjectsTool lists all projects on the platform.
type ListProjectsTool struct {
	DB *gorm.DB
}

func (t *ListProjectsTool) Name() string { return "list_projects" }
func (t *ListProjectsTool) Description() string {
	return "列出当前登录用户自己拥有的 projects/codesets，包括项目名称、ID、语言、状态等信息；返回空表示该账号没有 codesets"
}
func (t *ListProjectsTool) IsReadOnly() bool             { return true }
func (t *ListProjectsTool) IsConcurrencySafe() bool      { return true }
func (t *ListProjectsTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *ListProjectsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{}
}

func (t *ListProjectsTool) Validate(_ map[string]any) error { return nil }

func (t *ListProjectsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	actorID, err := requireActorUserID(ctx)
	if err != nil {
		return nil, err
	}
	if t.DB == nil {
		return nil, fmt.Errorf("list projects: database is nil")
	}

	var projects []models.Project
	query := t.DB.WithContext(ctx).Model(&models.Project{}).Where("owner_id = ?", actorID)
	if err := query.Order("created_at DESC").Limit(50).Find(&projects).Error; err != nil {
		return nil, fmt.Errorf("list projects: %w", err)
	}

	type projectSummary struct {
		ID        string `json:"id"`
		Name      string `json:"name"`
		Language  string `json:"language"`
		Status    string `json:"status"`
		CreatedAt string `json:"created_at"`
	}
	result := make([]projectSummary, len(projects))
	for i := range projects {
		p := &projects[i]
		result[i] = projectSummary{
			ID:        p.ID.String(),
			Name:      p.Name,
			Language:  p.Language,
			Status:    string(p.Visibility),
			CreatedAt: p.CreatedAt.Format("2006-01-02 15:04"),
		}
	}
	return result, nil
}

// --- GetProjectSummaryTool ---

type GetProjectSummaryTool struct {
	DB *gorm.DB
}

func (t *GetProjectSummaryTool) Name() string { return "get_project_summary" }
func (t *GetProjectSummaryTool) Description() string {
	return "获取指定项目的详细摘要信息，包括名称、语言、Job 统计等"
}
func (t *GetProjectSummaryTool) IsReadOnly() bool             { return true }
func (t *GetProjectSummaryTool) IsConcurrencySafe() bool      { return true }
func (t *GetProjectSummaryTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *GetProjectSummaryTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
	}
}

func (t *GetProjectSummaryTool) Validate(args map[string]any) error {
	return requireProjectID(args)
}

func (t *GetProjectSummaryTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID := getString(args, "project_id")

	project, err := loadReadableProject(ctx, t.DB, projectID)
	if err != nil {
		return nil, err
	}

	var jobCount int64
	var successCount int64
	t.DB.WithContext(ctx).Model(&models.Job{}).Where("project_id = ?", projectID).Count(&jobCount)
	t.DB.WithContext(ctx).Model(&models.Job{}).Where("project_id = ? AND status = ?", projectID, "success").Count(&successCount)

	return map[string]any{
		"id":           project.ID.String(),
		"name":         project.Name,
		"description":  project.Description,
		"language":     project.Language,
		"visibility":   string(project.Visibility),
		"total_jobs":   jobCount,
		"success_jobs": successCount,
		"created_at":   project.CreatedAt.Format("2006-01-02 15:04"),
	}, nil
}

// --- SwitchProjectContextTool ---

// SwitchProjectContextTool signals Cody to set the current project context.
// The actual context switch is handled by the Cody engine.
type SwitchProjectContextTool struct {
	DB *gorm.DB
}

func (t *SwitchProjectContextTool) Name() string { return "switch_project_context" }
func (t *SwitchProjectContextTool) Description() string {
	return "切换当前项目上下文，之后的工具调用将以指定项目为目标。调用前应先用 list_projects 确认项目 ID"
}
func (t *SwitchProjectContextTool) IsReadOnly() bool             { return false }
func (t *SwitchProjectContextTool) IsConcurrencySafe() bool      { return false }
func (t *SwitchProjectContextTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *SwitchProjectContextTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "要切换到的项目 ID"},
	}
}

func (t *SwitchProjectContextTool) Validate(args map[string]any) error {
	return requireProjectID(args)
}

func (t *SwitchProjectContextTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	projectID := getString(args, "project_id")

	project, err := loadReadableProject(ctx, t.DB, projectID)
	if err != nil {
		return nil, err
	}

	return map[string]any{
		"status":     "switched",
		"project_id": project.ID.String(),
		"name":       project.Name,
		"language":   project.Language,
		"message":    fmt.Sprintf("已切换到项目「%s」，后续的分析工具将使用此项目 ID", project.Name),
	}, nil
}

func requireActorUserID(ctx context.Context) (uuid.UUID, error) {
	actorID, ok := agent.ActorUserIDFromContext(ctx)
	if !ok || actorID == uuid.Nil {
		return uuid.Nil, fmt.Errorf("authenticated actor required")
	}
	return actorID, nil
}

func loadReadableProject(ctx context.Context, db *gorm.DB, projectID string) (*models.Project, error) {
	actorID, err := requireActorUserID(ctx)
	if err != nil {
		return nil, err
	}
	if db == nil {
		return nil, fmt.Errorf("project not found: %s", projectID)
	}

	id, err := uuid.Parse(projectID)
	if err != nil {
		return nil, fmt.Errorf("invalid project_id: %w", err)
	}

	var project models.Project
	if err := db.WithContext(ctx).First(&project, "id = ?", id).Error; err != nil {
		return nil, fmt.Errorf("project not found: %s", projectID)
	}
	if !assets.CanRead(actorID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, fmt.Errorf("project not found: %s", projectID)
	}
	return &project, nil
}

// --- RecallMemoryTool ---

type RecallMemoryTool struct {
	Store *memstore.Store
}

func (t *RecallMemoryTool) Name() string { return "recall_memory" }
func (t *RecallMemoryTool) Description() string {
	return "回忆用户级或项目级记忆，按语义向量优先检索，必要时按关键词回退"
}
func (t *RecallMemoryTool) IsReadOnly() bool             { return true }
func (t *RecallMemoryTool) IsConcurrencySafe() bool      { return true }
func (t *RecallMemoryTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *RecallMemoryTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "query", Type: "string", Required: false, Description: "搜索关键词，为空时返回最近的记忆"},
		{Name: "limit", Type: "integer", Required: false, Description: "返回数量，默认 10"},
		{Name: "scope", Type: "string", Required: false, Description: "记忆范围：user/project，默认 user", Enum: []string{"user", "project"}},
		{Name: "project_id", Type: "string", Required: false, Description: "项目级记忆的项目 ID；scope=project 时必填"},
		{Name: "kind", Type: "string", Required: false, Description: "记忆类型：preference/insight/correction/conclusion/note"},
	}
}

func (t *RecallMemoryTool) Validate(args map[string]any) error {
	if getString(args, "scope") == "project" {
		return requireString(args, "project_id")
	}
	return nil
}

func (t *RecallMemoryTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	query := getString(args, "query")
	limit := getInt(args, "limit", 10)
	ownerID := memoryToolOwnerID(ctx, args)
	q := memstore.Query{
		OwnerID: ownerID,
		Scope:   memoryScopeFromArgs(args),
		Text:    query,
		Kind:    memstore.Kind(getString(args, "kind")),
		Limit:   limit,
	}
	if q.Scope == memstore.ScopeProject {
		projectID, err := uuid.Parse(getString(args, "project_id"))
		if err != nil {
			return nil, fmt.Errorf("invalid project_id: %w", err)
		}
		q.ProjectID = &projectID
	}
	memories, err := t.Store.Search(ctx, q)
	if err != nil {
		return nil, err
	}
	if len(memories) == 0 {
		return map[string]any{"memories": []any{}, "message": "没有找到相关记忆"}, nil
	}
	return map[string]any{"memories": memories, "count": len(memories)}, nil
}

// --- SaveMemoryTool ---

type SaveMemoryTool struct {
	Store *memstore.Store
}

func (t *SaveMemoryTool) Name() string { return "save_memory" }
func (t *SaveMemoryTool) Description() string {
	return "保存用户级或项目级记忆，用于记住偏好、重要发现、纠偏、分析结论等"
}
func (t *SaveMemoryTool) IsReadOnly() bool             { return false }
func (t *SaveMemoryTool) IsConcurrencySafe() bool      { return false }
func (t *SaveMemoryTool) Category() agent.ToolCategory { return agent.ToolCategoryPlatform }

func (t *SaveMemoryTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "title", Type: "string", Required: true, Description: "记忆标题（简洁描述）"},
		{Name: "content", Type: "string", Required: true, Description: "记忆内容（详细信息）"},
		{Name: "type", Type: "string", Required: false, Description: "兼容旧参数：preference/insight/note/context，默认 note", Enum: []string{"preference", "insight", "note", "context"}},
		{Name: "kind", Type: "string", Required: false, Description: "记忆类型：preference/insight/correction/conclusion/note"},
		{Name: "scope", Type: "string", Required: false, Description: "记忆范围：user/project，默认 user", Enum: []string{"user", "project"}},
		{Name: "project_id", Type: "string", Required: false, Description: "项目级记忆的项目 ID；scope=project 时必填"},
		{Name: "source", Type: "string", Required: false, Description: "来源：auto/confirmed，默认 confirmed", Enum: []string{"auto", "confirmed"}},
		{Name: "tags", Type: "array", Required: false, Description: "标签列表"},
	}
}

func (t *SaveMemoryTool) Validate(args map[string]any) error {
	if err := requireString(args, "title"); err != nil {
		return err
	}
	if err := requireString(args, "content"); err != nil {
		return err
	}
	if getString(args, "scope") == "project" {
		return requireString(args, "project_id")
	}
	return nil
}

func (t *SaveMemoryTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	id := uuid.New()
	scope := memoryScopeFromArgs(args)
	var projectID *uuid.UUID
	if scope == memstore.ScopeProject {
		parsed, err := uuid.Parse(getString(args, "project_id"))
		if err != nil {
			return nil, fmt.Errorf("invalid project_id: %w", err)
		}
		projectID = &parsed
	}
	source := memstore.Source(getString(args, "source"))
	if source == "" {
		source = memstore.SourceConfirmed
	}
	kind := memoryKindFromArgs(args)
	tags := getStringSlice(args, "tags")
	entry, err := t.Store.Save(ctx, memstore.Memory{
		ID:        id,
		Scope:     scope,
		OwnerID:   memoryToolOwnerID(ctx, args),
		ProjectID: projectID,
		Kind:      kind,
		Title:     getString(args, "title"),
		Content:   getString(args, "content"),
		Source:    source,
		Meta: map[string]any{
			"legacy_type": getString(args, "type"),
			"tags":        tags,
		},
	})
	if err != nil {
		return nil, fmt.Errorf("save memory: %w", err)
	}
	return map[string]any{"status": "saved", "id": entry.ID.String(), "title": entry.Title, "scope": entry.Scope, "source": entry.Source}, nil
}

func memoryToolOwnerID(ctx context.Context, args map[string]any) uuid.UUID {
	if ownerID, ok := agent.ActorUserIDFromContext(ctx); ok {
		return ownerID
	}
	if raw := getString(args, "owner_id"); raw != "" {
		return memstore.OwnerIDFromLegacyString(raw)
	}
	if raw := getString(args, "user_id"); raw != "" {
		return memstore.OwnerIDFromLegacyString(raw)
	}
	return memstore.OwnerIDFromLegacyString("global")
}

func memoryScopeFromArgs(args map[string]any) memstore.Scope {
	if getString(args, "scope") == string(memstore.ScopeProject) {
		return memstore.ScopeProject
	}
	return memstore.ScopeUser
}

func memoryKindFromArgs(args map[string]any) memstore.Kind {
	if raw := getString(args, "kind"); raw != "" {
		return memstore.Kind(raw)
	}
	switch getString(args, "type") {
	case "preference":
		return memstore.KindPreference
	case "insight":
		return memstore.KindInsight
	case "context", "note", "":
		return memstore.KindNote
	default:
		return memstore.KindNote
	}
}
