package tools

import (
	"context"
	"fmt"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// --- ListProjectsTool ---

// ListProjectsTool lists all projects on the platform.
type ListProjectsTool struct {
	DB *gorm.DB
}

func (t *ListProjectsTool) Name() string                       { return "list_projects" }
func (t *ListProjectsTool) Description() string                { return "列出当前用户可访问的所有项目，包括项目名称、ID、语言、状态等信息" }
func (t *ListProjectsTool) IsReadOnly() bool                   { return true }
func (t *ListProjectsTool) IsConcurrencySafe() bool            { return true }
func (t *ListProjectsTool) Category() agent.ToolCategory       { return agent.ToolCategoryPlatform }

func (t *ListProjectsTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{}
}

func (t *ListProjectsTool) Validate(_ map[string]any) error { return nil }

func (t *ListProjectsTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	var projects []models.Project
	query := t.DB.WithContext(ctx).Model(&models.Project{})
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
	for i, p := range projects {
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

func (t *GetProjectSummaryTool) Name() string                       { return "get_project_summary" }
func (t *GetProjectSummaryTool) Description() string                { return "获取指定项目的详细摘要信息，包括名称、语言、Job 统计等" }
func (t *GetProjectSummaryTool) IsReadOnly() bool                   { return true }
func (t *GetProjectSummaryTool) IsConcurrencySafe() bool            { return true }
func (t *GetProjectSummaryTool) Category() agent.ToolCategory       { return agent.ToolCategoryPlatform }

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

	var project models.Project
	if err := t.DB.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, fmt.Errorf("project not found: %s", projectID)
	}

	var jobCount int64
	var successCount int64
	t.DB.WithContext(ctx).Model(&models.Job{}).Where("project_id = ?", projectID).Count(&jobCount)
	t.DB.WithContext(ctx).Model(&models.Job{}).Where("project_id = ? AND status = ?", projectID, "success").Count(&successCount)

	return map[string]any{
		"id":            project.ID.String(),
		"name":          project.Name,
		"description":   project.Description,
		"language":      project.Language,
		"visibility":    string(project.Visibility),
		"total_jobs":    jobCount,
		"success_jobs":  successCount,
		"created_at":    project.CreatedAt.Format("2006-01-02 15:04"),
	}, nil
}

// --- SwitchProjectContextTool ---

// SwitchProjectContextTool signals the advisor to set the current project context.
// The actual context switch is handled by the advisor engine.
type SwitchProjectContextTool struct {
	DB *gorm.DB
}

func (t *SwitchProjectContextTool) Name() string                       { return "switch_project_context" }
func (t *SwitchProjectContextTool) Description() string                { return "切换当前项目上下文，之后的工具调用将以指定项目为目标。调用前应先用 list_projects 确认项目 ID" }
func (t *SwitchProjectContextTool) IsReadOnly() bool                   { return false }
func (t *SwitchProjectContextTool) IsConcurrencySafe() bool            { return false }
func (t *SwitchProjectContextTool) Category() agent.ToolCategory       { return agent.ToolCategoryPlatform }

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

	// Verify project exists
	var project models.Project
	if err := t.DB.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, fmt.Errorf("project not found: %s", projectID)
	}

	return map[string]any{
		"status":     "switched",
		"project_id": project.ID.String(),
		"name":       project.Name,
		"language":   project.Language,
		"message":    fmt.Sprintf("已切换到项目「%s」，后续的分析工具将使用此项目 ID", project.Name),
	}, nil
}

// --- RecallGlobalMemoryTool ---

type RecallGlobalMemoryTool struct {
	Store *agent.GlobalMemoryStore
}

func (t *RecallGlobalMemoryTool) Name() string                       { return "recall_memory" }
func (t *RecallGlobalMemoryTool) Description() string                { return "回忆全局记忆，按关键词搜索用户的历史偏好、洞察和备注" }
func (t *RecallGlobalMemoryTool) IsReadOnly() bool                   { return true }
func (t *RecallGlobalMemoryTool) IsConcurrencySafe() bool            { return true }
func (t *RecallGlobalMemoryTool) Category() agent.ToolCategory       { return agent.ToolCategoryPlatform }

func (t *RecallGlobalMemoryTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "query", Type: "string", Required: false, Description: "搜索关键词，为空时返回最近的记忆"},
		{Name: "limit", Type: "integer", Required: false, Description: "返回数量，默认 10"},
	}
}

func (t *RecallGlobalMemoryTool) Validate(_ map[string]any) error { return nil }

func (t *RecallGlobalMemoryTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	query := getString(args, "query")
	limit := getInt(args, "limit", 10)
	// Use "global" as the user directory for now (shared across users)
	memories, err := t.Store.Search("global", query, limit)
	if err != nil {
		return nil, err
	}
	if len(memories) == 0 {
		return map[string]any{"memories": []any{}, "message": "没有找到相关记忆"}, nil
	}
	return map[string]any{"memories": memories, "count": len(memories)}, nil
}

// --- SaveGlobalMemoryTool ---

type SaveGlobalMemoryTool struct {
	Store *agent.GlobalMemoryStore
}

func (t *SaveGlobalMemoryTool) Name() string                       { return "save_memory" }
func (t *SaveGlobalMemoryTool) Description() string                { return "保存全局记忆，用于记住用户的偏好、重要发现、分析结论等" }
func (t *SaveGlobalMemoryTool) IsReadOnly() bool                   { return false }
func (t *SaveGlobalMemoryTool) IsConcurrencySafe() bool            { return false }
func (t *SaveGlobalMemoryTool) Category() agent.ToolCategory       { return agent.ToolCategoryPlatform }

func (t *SaveGlobalMemoryTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "title", Type: "string", Required: true, Description: "记忆标题（简洁描述）"},
		{Name: "content", Type: "string", Required: true, Description: "记忆内容（详细信息）"},
		{Name: "type", Type: "string", Required: false, Description: "记忆类型：preference/insight/note/context，默认 note", Enum: []string{"preference", "insight", "note", "context"}},
		{Name: "tags", Type: "array", Required: false, Description: "标签列表"},
	}
}

func (t *SaveGlobalMemoryTool) Validate(args map[string]any) error {
	if err := requireString(args, "title"); err != nil {
		return err
	}
	return requireString(args, "content")
}

func (t *SaveGlobalMemoryTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	import_id := fmt.Sprintf("mem-%d", timeNowUnixMilli())
	memType := getString(args, "type")
	if memType == "" {
		memType = "note"
	}

	var tags []string
	if raw, ok := args["tags"]; ok {
		if arr, ok := raw.([]any); ok {
			for _, v := range arr {
				if s, ok := v.(string); ok {
					tags = append(tags, s)
				}
			}
		}
	}

	entry := agent.GlobalMemoryEntry{
		ID:        import_id,
		Type:      agent.GlobalMemoryType(memType),
		UserID:    "global",
		Title:     getString(args, "title"),
		Content:   getString(args, "content"),
		Tags:      tags,
		CreatedAt: timeNow(),
		LastUsed:  timeNow(),
		UseCount:  0,
	}

	if err := t.Store.Save(entry); err != nil {
		return nil, fmt.Errorf("save memory: %w", err)
	}
	return map[string]any{"status": "saved", "id": import_id, "title": entry.Title}, nil
}
