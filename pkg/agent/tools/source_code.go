package tools

import (
	"context"
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// FileContentProvider abstracts file content retrieval.
type FileContentProvider interface {
	GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error)
}

// --- GetSourceCodeTool ---

type GetSourceCodeTool struct {
	FileProvider FileContentProvider
}

func (t *GetSourceCodeTool) Name() string        { return "get_source_code" }
func (t *GetSourceCodeTool) Description() string  { return "获取指定源文件的代码内容，可指定行号范围。用于查看函数的实际实现" }
func (t *GetSourceCodeTool) IsReadOnly() bool     { return true }
func (t *GetSourceCodeTool) IsConcurrencySafe() bool { return true }
func (t *GetSourceCodeTool) Category() agent.ToolCategory { return agent.ToolCategoryFile }

func (t *GetSourceCodeTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "项目 ID"},
		{Name: "file", Type: "string", Required: true, Description: "源文件相对路径"},
		{Name: "start_line", Type: "integer", Required: false, Description: "起始行号"},
		{Name: "end_line", Type: "integer", Required: false, Description: "结束行号"},
	}
}

func (t *GetSourceCodeTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil { return err }
	return requireString(args, "file")
}

func (t *GetSourceCodeTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.FileProvider == nil {
		return nil, fmt.Errorf("source code retrieval not available")
	}

	projectID := getString(args, "project_id")
	filePath := getString(args, "file")
	content, err := t.FileProvider.GetContentByProjectID(ctx, projectID, filePath)
	if err != nil {
		return nil, err
	}

	startLine := getInt(args, "start_line", 0)
	endLine := getInt(args, "end_line", 0)

	if startLine > 0 || endLine > 0 {
		lines := strings.Split(content, "\n")
		if startLine < 1 {
			startLine = 1
		}
		if endLine <= 0 || endLine > len(lines) {
			endLine = len(lines)
		}
		if startLine > len(lines) {
			startLine = len(lines)
		}
		if endLine-startLine+1 > 200 {
			endLine = startLine + 199
		}
		var sb strings.Builder
		for i := startLine - 1; i < endLine && i < len(lines); i++ {
			sb.WriteString(fmt.Sprintf("%4d | %s\n", i+1, lines[i]))
		}
		content = sb.String()
	} else if len(content) > 0 {
		lines := strings.Split(content, "\n")
		if len(lines) > 200 {
			var sb strings.Builder
			for i := 0; i < 200; i++ {
				sb.WriteString(fmt.Sprintf("%4d | %s\n", i+1, lines[i]))
			}
			sb.WriteString(fmt.Sprintf("... (共 %d 行，已截取前 200 行)\n", len(lines)))
			content = sb.String()
		}
	}

	return map[string]any{"file": filePath, "content": content}, nil
}
