package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// FileContentProvider abstracts file content retrieval so the executor
// does not depend on the full files API package.
type FileContentProvider interface {
	GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error)
}

// Neo4jToolExecutor implements ToolExecutor by delegating to neo4jclient.Client.
type Neo4jToolExecutor struct {
	client       *neo4jclient.Client
	fileProvider FileContentProvider
}

// NewNeo4jToolExecutor creates a tool executor backed by the Neo4j client.
// fileProvider is optional — pass nil if source code retrieval is not needed.
func NewNeo4jToolExecutor(client *neo4jclient.Client, fileProvider FileContentProvider) *Neo4jToolExecutor {
	return &Neo4jToolExecutor{client: client, fileProvider: fileProvider}
}

// ListTools returns all available tool names.
func (e *Neo4jToolExecutor) ListTools() []string {
	infos := e.ListToolInfos()
	names := make([]string, len(infos))
	for i, info := range infos {
		names[i] = info.Name
	}
	return names
}

// arg helpers for tool definitions.
func reqArg(name, typ, desc string) ToolArgInfo {
	return ToolArgInfo{Name: name, Type: typ, Required: true, Description: desc}
}
func optArg(name, typ, desc string) ToolArgInfo {
	return ToolArgInfo{Name: name, Type: typ, Required: false, Description: desc}
}

var projectIDArg = reqArg("project_id", "string", "项目 ID")

// ListToolInfos returns detailed descriptions of all available tools.
func (e *Neo4jToolExecutor) ListToolInfos() []ToolInfo {
	tools := []ToolInfo{
		{
			Name:        "list_packages",
			Description: "获取项目中所有包的列表，包含文件数、类型数、函数数统计",
			Args:        []ToolArgInfo{projectIDArg, optArg("filter", "string", "包名关键词过滤")},
			Example:     `{"project_id":"xxx"}`,
		},
		{
			Name:        "list_package_contents",
			Description: "列出指定包内的所有声明（函数、结构体、接口等），可按类型过滤",
			Args:        []ToolArgInfo{projectIDArg, reqArg("package", "string", "包路径"), optArg("kind", "string", "过滤类型: Function/Struct/Interface/Method")},
			Example:     `{"project_id":"xxx","package":"github.com/foo/bar","kind":"Function"}`,
		},
		{
			Name:        "get_entity_detail",
			Description: "获取指定代码实体的完整详情，包括方法列表、字段、实现的接口、调用关系",
			Args:        []ToolArgInfo{projectIDArg, reqArg("entity_id", "string", "实体 ID 或 qualified_name")},
			Example:     `{"project_id":"xxx","entity_id":"github.com/foo/bar.MyStruct"}`,
		},
		{
			Name:        "get_file_declarations",
			Description: "获取指定源文件中定义的所有代码实体",
			Args:        []ToolArgInfo{projectIDArg, reqArg("file", "string", "源文件相对路径")},
			Example:     `{"project_id":"xxx","file":"pkg/api/handler.go"}`,
		},
		{
			Name:        "get_transitive_deps",
			Description: "获取指定包的传递性依赖（该包直接和间接导入的所有包）",
			Args:        []ToolArgInfo{projectIDArg, reqArg("package", "string", "包路径"), optArg("max_depth", "int", "最大深度，默认 5")},
			Example:     `{"project_id":"xxx","package":"github.com/foo/bar","max_depth":3}`,
		},
		{
			Name:        "detect_circular_deps",
			Description: "检测项目中所有包级别的循环依赖路径",
			Args:        []ToolArgInfo{projectIDArg},
			Example:     `{"project_id":"xxx"}`,
		},
		{
			Name:        "get_callers",
			Description: "查找调用指定函数/方法的所有上游调用者，支持多层递归",
			Args:        []ToolArgInfo{projectIDArg, reqArg("function_id", "string", "函数实体 ID 或 qualified_name"), optArg("max_depth", "int", "最大深度，默认 3")},
			Example:     `{"project_id":"xxx","function_id":"github.com/foo/bar.HandleRequest","max_depth":3}`,
		},
		{
			Name:        "get_callees",
			Description: "查找指定函数/方法调用的所有下游被调用者，支持多层递归",
			Args:        []ToolArgInfo{projectIDArg, reqArg("function_id", "string", "函数实体 ID 或 qualified_name"), optArg("max_depth", "int", "最大深度，默认 3")},
			Example:     `{"project_id":"xxx","function_id":"github.com/foo/bar.HandleRequest"}`,
		},
		{
			Name:        "get_call_path",
			Description: "查找两个函数之间的最短调用路径",
			Args:        []ToolArgInfo{projectIDArg, reqArg("from_id", "string", "起始函数 ID"), reqArg("to_id", "string", "目标函数 ID"), optArg("max_depth", "int", "最大深度，默认 10")},
			Example:     `{"project_id":"xxx","from_id":"main.main","to_id":"db.Query"}`,
		},
		{
			Name:        "get_call_hotspots",
			Description: "获取项目中被调用次数最多的函数/方法（调用热点），用于识别核心入口和关键依赖",
			Args:        []ToolArgInfo{projectIDArg, optArg("limit", "int", "返回数量，默认 20")},
			Example:     `{"project_id":"xxx","limit":15}`,
		},
		{
			Name:        "analyze_impact",
			Description: "分析修改指定实体后的影响范围，包括直接/间接调用者、接口实现者、字段读写者",
			Args:        []ToolArgInfo{projectIDArg, reqArg("entity_id", "string", "要分析的实体 ID"), optArg("max_depth", "int", "最大深度，默认 3")},
			Example:     `{"project_id":"xxx","entity_id":"github.com/foo/bar.ProcessOrder"}`,
		},
		{
			Name:        "get_implementations",
			Description: "查找实现了指定接口的所有类型",
			Args:        []ToolArgInfo{projectIDArg, reqArg("interface_id", "string", "接口实体 ID")},
			Example:     `{"project_id":"xxx","interface_id":"io.Reader"}`,
		},
		{
			Name:        "get_interfaces_of",
			Description: "查找指定类型实现的所有接口",
			Args:        []ToolArgInfo{projectIDArg, reqArg("type_id", "string", "类型实体 ID")},
			Example:     `{"project_id":"xxx","type_id":"github.com/foo/bar.MyStruct"}`,
		},
		{
			Name:        "get_field_access",
			Description: "查询指定结构体字段被哪些函数读取或写入",
			Args:        []ToolArgInfo{projectIDArg, reqArg("field_id", "string", "字段实体 ID")},
			Example:     `{"project_id":"xxx","field_id":"github.com/foo/bar.Config.Debug"}`,
		},
		{
			Name:        "detect_write_conflicts",
			Description: "检测被多个函数同时写入的字段（潜在并发冲突风险点）",
			Args:        []ToolArgInfo{projectIDArg},
			Example:     `{"project_id":"xxx"}`,
		},
		{
			Name:        "get_complexity_report",
			Description: "获取圈复杂度最高的函数排名，识别需要重构的复杂函数",
			Args:        []ToolArgInfo{projectIDArg, optArg("min_complexity", "int", "最低复杂度阈值，默认 5"), optArg("limit", "int", "返回数量，默认 50")},
			Example:     `{"project_id":"xxx","min_complexity":10,"limit":20}`,
		},
		{
			Name:        "detect_dead_code",
			Description: "检测未被任何函数调用的导出函数（潜在死代码）",
			Args:        []ToolArgInfo{projectIDArg, optArg("exclude_patterns", "[]string", "排除的模式列表")},
			Example:     `{"project_id":"xxx","exclude_patterns":["test","mock"]}`,
		},
		{
			Name:        "get_coupling_report",
			Description: "获取包级别的耦合度报告，包含传入/传出耦合和不稳定性指标",
			Args:        []ToolArgInfo{projectIDArg},
			Example:     `{"project_id":"xxx"}`,
		},
		{
			Name:        "get_goroutine_launches",
			Description: "获取项目中所有 goroutine 启动点（go 语句）的位置和函数信息",
			Args:        []ToolArgInfo{projectIDArg},
			Example:     `{"project_id":"xxx"}`,
		},
		{
			Name:        "search_entities",
			Description: "按名字关键词模糊搜索代码实体（函数、结构体、接口等），用于查找目标实体的 ID",
			Args:        []ToolArgInfo{projectIDArg, reqArg("keyword", "string", "搜索关键词"), optArg("kind", "string", "实体类型过滤: Function/Struct/Interface/Method/Package"), optArg("limit", "int", "返回数量，默认 20")},
			Example:     `{"project_id":"xxx","keyword":"Handler","kind":"Function","limit":10}`,
		},
		{
			Name:        "get_source_code",
			Description: "获取指定源文件的代码内容，可指定行号范围。用于查看函数的实际实现",
			Args:        []ToolArgInfo{projectIDArg, reqArg("file", "string", "源文件相对路径"), optArg("start_line", "int", "起始行号"), optArg("end_line", "int", "结束行号")},
			Example:     `{"project_id":"xxx","file":"pkg/api/handler.go","start_line":10,"end_line":50}`,
		},
		{
			Name:        "execute_cypher",
			Description: "执行自定义只读 Cypher 查询。当预定义工具无法满足分析需求时使用。查询中可用 $projectId 引用当前项目 ID。禁止写操作（CREATE/DELETE/SET 等）",
			Args: []ToolArgInfo{
				projectIDArg,
				reqArg("cypher", "string", "Cypher 查询语句（只读）"),
				optArg("max_rows", "int", "最大返回行数，默认 50，上限 200"),
			},
			Example: `{"project_id":"xxx","cypher":"MATCH (f:Function) WHERE f.project_id = $projectId AND f.name CONTAINS 'Handle' RETURN f.name, f.file LIMIT 20"}`,
		},
	}
	return tools
}

// Execute runs a tool by name with JSON args and returns JSON output.
func (e *Neo4jToolExecutor) Execute(ctx context.Context, toolName string, argsJSON string) (string, error) {
	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return "", fmt.Errorf("parse tool args: %w", err)
	}

	getString := func(key string) string {
		v, _ := args[key].(string)
		return v
	}
	getInt := func(key string, def int) int {
		switch v := args[key].(type) {
		case float64:
			return int(v)
		case int:
			return v
		default:
			return def
		}
	}
	getStringSlice := func(key string) []string {
		raw, ok := args[key].([]any)
		if !ok {
			return nil
		}
		out := make([]string, 0, len(raw))
		for _, v := range raw {
			if s, ok := v.(string); ok {
				out = append(out, s)
			}
		}
		return out
	}

	projectID := getString("project_id")

	var result any
	var err error

	switch strings.ToLower(toolName) {
	case "list_packages":
		result, err = e.client.ListPackages(ctx, projectID, getString("filter"))
	case "list_package_contents":
		result, err = e.client.ListPackageContents(ctx, projectID, getString("package"), getString("kind"))
	case "get_entity_detail":
		result, err = e.client.GetEntityDetail(ctx, projectID, getString("entity_id"))
	case "get_file_declarations":
		result, err = e.client.GetFileDeclarations(ctx, projectID, getString("file"))
	case "get_transitive_deps":
		result, err = e.client.GetTransitiveDeps(ctx, projectID, getString("package"), getInt("max_depth", 5))
	case "detect_circular_deps":
		result, err = e.client.DetectCircularDeps(ctx, projectID)
	case "get_callers":
		result, err = e.client.GetCallers(ctx, projectID, getString("function_id"), getInt("max_depth", 3))
	case "get_callees":
		result, err = e.client.GetCallees(ctx, projectID, getString("function_id"), getInt("max_depth", 3))
	case "get_call_path":
		result, err = e.client.GetCallPath(ctx, projectID, getString("from_id"), getString("to_id"), getInt("max_depth", 10))
	case "get_call_hotspots":
		result, err = e.client.GetCallHotspots(ctx, projectID, getInt("limit", 20))
	case "analyze_impact":
		result, err = e.client.AnalyzeImpact(ctx, projectID, getString("entity_id"), getInt("max_depth", 3))
	case "get_implementations":
		result, err = e.client.GetImplementations(ctx, projectID, getString("interface_id"))
	case "get_interfaces_of":
		result, err = e.client.GetInterfacesOf(ctx, projectID, getString("type_id"))
	case "get_field_access":
		result, err = e.client.GetFieldAccess(ctx, projectID, getString("field_id"))
	case "detect_write_conflicts":
		result, err = e.client.DetectWriteConflicts(ctx, projectID)
	case "get_complexity_report":
		result, err = e.client.GetComplexityReport(ctx, projectID, getInt("min_complexity", 5), getInt("limit", 50))
	case "detect_dead_code":
		result, err = e.client.DetectDeadCode(ctx, projectID, getStringSlice("exclude_patterns"))
	case "get_coupling_report":
		result, err = e.client.GetCouplingReport(ctx, projectID)
	case "get_goroutine_launches":
		result, err = e.client.GetGoroutineLaunches(ctx, projectID)
	case "search_entities":
		result, err = e.client.SearchEntities(ctx, projectID, getString("keyword"), getString("kind"), getInt("limit", 20))
	case "get_source_code":
		if e.fileProvider == nil {
			return "", fmt.Errorf("source code retrieval not available")
		}
		content, ferr := e.fileProvider.GetContentByProjectID(ctx, projectID, getString("file"))
		if ferr != nil {
			return "", ferr
		}
		startLine := getInt("start_line", 0)
		endLine := getInt("end_line", 0)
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
			// Limit to 200 lines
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
		result = map[string]any{"file": getString("file"), "content": content}
	case "execute_cypher":
		maxRows := getInt("max_rows", 50)
		if maxRows > 200 {
			maxRows = 200
		}
		result, err = e.client.ExecuteCypherQuery(ctx, projectID, getString("cypher"), maxRows)
	default:
		return "", fmt.Errorf("unknown tool: %s", toolName)
	}

	if err != nil {
		return "", err
	}

	out, err := json.Marshal(result)
	if err != nil {
		return "", fmt.Errorf("marshal tool result: %w", err)
	}
	return string(out), nil
}
