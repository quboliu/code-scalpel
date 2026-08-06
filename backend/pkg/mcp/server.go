// Package mcp implements an MCP (Model Context Protocol) server that exposes
// code knowledge graph analysis capabilities as tools for AI agents.
package mcp

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// Config holds MCP server configuration.
type Config struct {
	Neo4jURI      string
	Neo4jUsername string
	Neo4jPassword string
	Neo4jDatabase string
}

type graphReadModel interface {
	NavigationReader() query.NavigationReader
	DependencyReader() query.DependencyReader
	CallGraphReader() query.CallGraphReader
	EntityRelationReader() query.EntityRelationReader
	QualityReader() query.QualityReader
	SnapshotReader() query.SnapshotReader
	RawReader() query.RawReader
}

// NewServer creates an MCP server with all code analysis tools registered.
//
// v1.1 P1.1: MCP server-instructions playbook 通过 ServerOptions.Instructions
// 返回客户端 (initialize response)；InitializedHandler 接 notifications/initialized
// 并 emit codescalpel_mcp_initialize_total metric。
func NewServer(model graphReadModel) *mcp.Server {
	server := mcp.NewServer(&mcp.Implementation{
		Name:    "code-scalpel",
		Version: "1.0.0",
	}, &mcp.ServerOptions{
		Instructions: Playbook(),
		InitializedHandler: func(_ context.Context, _ *mcp.InitializedRequest) {
			// client_name 字段 go-sdk 暂未直接暴露；P1 gate 后看是否接入
			metrics.MCPInitializeTotal.WithLabelValues("unknown", "1.0.0").Inc()
		},
	})

	registerNavigationTools(server, model)
	registerDependencyTools(server, model)
	registerCallChainTools(server, model)
	registerImpactTools(server, model)
	registerTypeTools(server, model)
	registerDataFlowTools(server, model)
	registerQualityTools(server, model)
	registerConcurrencyTools(server, model)
	registerSnapshotTools(server, model)
	registerQueryTools(server, model)

	return server
}

// ──────────────────────────────────────────────
// Navigation Tools
// ──────────────────────────────────────────────

type ListPackagesArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID (UUID)"`
	Filter    string `json:"filter,omitempty" jsonschema:"按包路径模糊过滤"`
}

type ListPackageContentsArgs struct {
	ProjectID   string `json:"project_id" jsonschema:"项目 ID"`
	PackagePath string `json:"package" jsonschema:"包的完整路径"`
	Kind        string `json:"kind,omitempty" jsonschema:"过滤类型: struct/interface/function/method/variable/constant"`
}

type GetEntityDetailArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	EntityID  string `json:"entity_id" jsonschema:"实体 ID，如 struct:github.com/foo/bar.MyStruct"`
}

type GetFileDeclarationsArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	FilePath  string `json:"file" jsonschema:"文件路径"`
}

func registerNavigationTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_packages",
		Description: "列出项目中的所有包及其基本信息（路径、文件数、类型数、函数数）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ListPackagesArgs) (any, error) {
		return m.NavigationReader().ListPackages(ctx, args.ProjectID, args.Filter)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_package_contents",
		Description: "列出某个包内的所有顶级声明（类型、函数、变量、常量），可按 kind 过滤",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ListPackageContentsArgs) (any, error) {
		return m.NavigationReader().ListPackageContents(ctx, args.ProjectID, args.PackagePath, args.Kind)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_entity_detail",
		Description: "获取某个代码实体的详细信息（属性、方法、字段、实现的接口、嵌入的类型等）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args GetEntityDetailArgs) (any, error) {
		return m.NavigationReader().EntityDetail(ctx, args.ProjectID, args.EntityID)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_file_declarations",
		Description: "获取某个文件中的所有声明（函数、类型、变量、常量）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args GetFileDeclarationsArgs) (any, error) {
		return m.NavigationReader().FileDeclarations(ctx, args.ProjectID, args.FilePath)
	}))
}

// ──────────────────────────────────────────────
// Dependency Analysis Tools
// ──────────────────────────────────────────────

type GetImportsArgs struct {
	ProjectID   string `json:"project_id" jsonschema:"项目 ID"`
	PackagePath string `json:"package" jsonschema:"包路径"`
	Direction   string `json:"direction,omitempty" jsonschema:"方向: outgoing(我依赖谁)/incoming(谁依赖我)/both(双向)，默认 both"`
}

type GetTransitiveDepsArgs struct {
	ProjectID   string `json:"project_id" jsonschema:"项目 ID"`
	PackagePath string `json:"package" jsonschema:"包路径"`
	MaxDepth    int    `json:"max_depth,omitempty" jsonschema:"最大展开深度，默认 10"`
}

type ProjectOnlyArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
}

func registerDependencyTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_imports",
		Description: "获取某个包的直接依赖（我导入了谁）和被依赖关系（谁导入了我）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args GetImportsArgs) (any, error) {
		return m.DependencyReader().PackageImports(ctx, args.ProjectID, args.PackagePath, args.Direction)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_transitive_deps",
		Description: "获取某个包的所有传递依赖（递归展开导入链），返回包路径和深度",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args GetTransitiveDepsArgs) (any, error) {
		depth := args.MaxDepth
		if depth <= 0 {
			depth = 10
		}
		return m.DependencyReader().TransitiveDeps(ctx, args.ProjectID, args.PackagePath, depth)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "detect_circular_deps",
		Description: "检测项目中的包级循环依赖",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ProjectOnlyArgs) (any, error) {
		return m.DependencyReader().CircularDeps(ctx, args.ProjectID)
	}))
}

// ──────────────────────────────────────────────
// Call Chain Analysis Tools
// ──────────────────────────────────────────────

type FunctionDepthArgs struct {
	ProjectID  string `json:"project_id" jsonschema:"项目 ID"`
	FunctionID string `json:"function_id" jsonschema:"函数 ID，如 func:pkg.FuncName 或 method:pkg.Type.Method"`
	MaxDepth   int    `json:"max_depth,omitempty" jsonschema:"最大展开深度，默认 3"`
}

type CallPathArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	FromID    string `json:"from" jsonschema:"起始函数 ID"`
	ToID      string `json:"to" jsonschema:"目标函数 ID"`
	MaxDepth  int    `json:"max_depth,omitempty" jsonschema:"最大搜索深度，默认 15"`
}

type LimitArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	Limit     int    `json:"limit,omitempty" jsonschema:"返回数量限制，默认 20"`
}

func registerCallChainTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_callers",
		Description: "获取某个函数/方法的所有调用方（上游），支持多层展开",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args FunctionDepthArgs) (any, error) {
		return m.CallGraphReader().Callers(ctx, args.ProjectID, args.FunctionID, args.MaxDepth)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_callees",
		Description: "获取某个函数/方法调用的所有函数（下游），支持多层展开",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args FunctionDepthArgs) (any, error) {
		return m.CallGraphReader().Callees(ctx, args.ProjectID, args.FunctionID, args.MaxDepth)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_call_path",
		Description: "查找两个函数之间的最短调用路径",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args CallPathArgs) (any, error) {
		return m.CallGraphReader().CallPath(ctx, args.ProjectID, args.FromID, args.ToID, args.MaxDepth)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_call_hotspots",
		Description: "获取被调用次数最多的函数排行",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args LimitArgs) (any, error) {
		return m.CallGraphReader().CallHotspots(ctx, args.ProjectID, args.Limit)
	}))
}

// ──────────────────────────────────────────────
// Impact Analysis Tools
// ──────────────────────────────────────────────

type ImpactArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	EntityID  string `json:"entity_id" jsonschema:"要分析影响的实体 ID"`
	MaxDepth  int    `json:"max_depth,omitempty" jsonschema:"传递影响的最大分析深度，默认 3"`
}

func registerImpactTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "analyze_impact",
		Description: "分析修改某个代码实体后的影响范围：直接调用方、传递调用方、接口实现者、字段读写方等",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ImpactArgs) (any, error) {
		return m.EntityRelationReader().Impact(ctx, args.ProjectID, args.EntityID, args.MaxDepth)
	}))
}

// ──────────────────────────────────────────────
// Interface & Type Analysis Tools
// ──────────────────────────────────────────────

type InterfaceArgs struct {
	ProjectID   string `json:"project_id" jsonschema:"项目 ID"`
	InterfaceID string `json:"interface_id" jsonschema:"接口 ID，如 interface:pkg.MyInterface"`
}

type TypeArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	TypeID    string `json:"type_id" jsonschema:"类型 ID，如 struct:pkg.MyStruct"`
}

func registerTypeTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_implementations",
		Description: "获取某个接口的所有实现类型（Go 隐式接口实现）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args InterfaceArgs) (any, error) {
		return m.EntityRelationReader().Implementations(ctx, args.ProjectID, args.InterfaceID)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_interfaces_of",
		Description: "获取某个类型实现了哪些接口",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args TypeArgs) (any, error) {
		return m.EntityRelationReader().InterfacesOf(ctx, args.ProjectID, args.TypeID)
	}))
}

// ──────────────────────────────────────────────
// Data Flow Analysis Tools
// ──────────────────────────────────────────────

type FieldAccessArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	FieldID   string `json:"field_id" jsonschema:"字段/变量 ID，如 field:pkg.Struct.Field 或 var:pkg.Var"`
}

func registerDataFlowTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_field_access",
		Description: "获取某个结构体字段或变量的所有读写操作者（哪些函数读了它、写了它）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args FieldAccessArgs) (any, error) {
		return m.EntityRelationReader().FieldAccess(ctx, args.ProjectID, args.FieldID)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "detect_write_conflicts",
		Description: "检测同一字段/变量被多个函数写入的情况（潜在并发安全问题）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ProjectOnlyArgs) (any, error) {
		return m.QualityReader().WriteConflicts(ctx, args.ProjectID)
	}))
}

// ──────────────────────────────────────────────
// Quality Analysis Tools
// ──────────────────────────────────────────────

type ComplexityArgs struct {
	ProjectID     string `json:"project_id" jsonschema:"项目 ID"`
	MinComplexity int    `json:"min_complexity,omitempty" jsonschema:"最低圈复杂度阈值，默认 5"`
	Limit         int    `json:"limit,omitempty" jsonschema:"返回数量限制，默认 50"`
}

type DeadCodeArgs struct {
	ProjectID       string   `json:"project_id" jsonschema:"项目 ID"`
	ExcludePatterns []string `json:"exclude,omitempty" jsonschema:"排除包含这些关键字的函数"`
}

func registerQualityTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_complexity_report",
		Description: "获取函数圈复杂度排行（高复杂度 = 难维护）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ComplexityArgs) (any, error) {
		return m.QualityReader().ComplexityReport(ctx, args.ProjectID, args.MinComplexity, args.Limit)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "detect_dead_code",
		Description: "检测无调用者的导出函数（潜在死代码），自动排除 main/init/test",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args DeadCodeArgs) (any, error) {
		return m.QualityReader().DeadCode(ctx, args.ProjectID, args.ExcludePatterns)
	}))

	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_coupling_report",
		Description: "获取包级耦合度分析（传入耦合Ca、传出耦合Ce、不稳定度 I=Ce/(Ca+Ce)）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ProjectOnlyArgs) (any, error) {
		return m.DependencyReader().CouplingReport(ctx, args.ProjectID)
	}))
}

// ──────────────────────────────────────────────
// Concurrency Analysis Tools
// ──────────────────────────────────────────────

func registerConcurrencyTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_goroutine_launches",
		Description: "获取所有 goroutine 启动点和目标函数（go 语句分析）",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ProjectOnlyArgs) (any, error) {
		return m.QualityReader().GoroutineLaunches(ctx, args.ProjectID)
	}))
}

// ──────────────────────────────────────────────
// Snapshot / Versioning Tools
// ──────────────────────────────────────────────

func registerSnapshotTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_snapshots",
		Description: "列出项目的所有分析快照（版本历史），按版本号降序",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args ProjectOnlyArgs) (any, error) {
		return m.SnapshotReader().ListSnapshots(ctx, args.ProjectID)
	}))
}

// ──────────────────────────────────────────────
// Raw Query Tool
// ──────────────────────────────────────────────

type CypherArgs struct {
	ProjectID string `json:"project_id" jsonschema:"项目 ID"`
	Cypher    string `json:"cypher" jsonschema:"只读 Cypher 查询语句"`
}

func registerQueryTools(s *mcp.Server, model graphReadModel) {
	mcp.AddTool(s, &mcp.Tool{
		Name:        "execute_cypher",
		Description: "执行自定义的只读 Cypher 查询（高级用法，用于组合分析）。查询必须包含 project_id 过滤。",
	}, makeHandler(model, func(ctx context.Context, m graphReadModel, args CypherArgs) (any, error) {
		// RawReader 是 MCP 唯一 raw Cypher 入口。
		return m.RawReader().RawCypher(ctx, args.ProjectID, args.Cypher, 200)
	}))
}

// ──────────────────────────────────────────────
// Generic handler factory
// ──────────────────────────────────────────────

// makeHandler 只负责 MCP 错误封装和 JSON 编码，不改变 reader 返回结构。
func makeHandler[In any](model graphReadModel, fn func(context.Context, graphReadModel, In) (any, error)) func(context.Context, *mcp.CallToolRequest, In) (*mcp.CallToolResult, any, error) {
	return func(ctx context.Context, req *mcp.CallToolRequest, args In) (*mcp.CallToolResult, any, error) {
		result, err := fn(ctx, model, args)
		if err != nil {
			return &mcp.CallToolResult{
				Content: []mcp.Content{
					&mcp.TextContent{Text: fmt.Sprintf("Error: %v", err)},
				},
				IsError: true,
			}, nil, nil
		}

		data, err := json.MarshalIndent(result, "", "  ")
		if err != nil {
			return &mcp.CallToolResult{
				Content: []mcp.Content{
					&mcp.TextContent{Text: fmt.Sprintf("Error marshaling result: %v", err)},
				},
				IsError: true,
			}, nil, nil
		}

		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: string(data)},
			},
		}, nil, nil
	}
}
