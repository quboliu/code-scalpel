# 部署与验证

## 构建检查

- Go 编译 `go build ./...`：通过
- Docker server 镜像构建：成功

## 部署

- `docker compose up -d server`：容器重新创建并启动成功

## API 验证

### go/types API 字段提取能力验证

使用测试脚本对本项目自身代码运行 `go/types` 字段提取，结果：

- `AnalysisResult`：3 个字段（Packages, CallGraph, Statistics）
- `CallGraphEdge`：3 个字段（From, To, Position）
- `Collector`：4 个字段（pkgs, prog, cg, fset — 含非导出字段）
- 字段名、类型、嵌入标记、导出标记全部正确

### 代码路径验证

- `collector.go`：`TypeInfo.Fields` 字段已添加
- `collectTypeInfo()`：使用 `named.Underlying().(*types.Struct)` 正确提取字段
- `ir_converter.go`：生成 `NODE_TYPE_FIELD` 节点 + `EDGE_TYPE_CONTAINS` 边
- `ir_converter.go`：嵌入字段生成 `EDGE_TYPE_EMBEDS` 边
- `treesitter/go.go`：`extractFieldDecl()` 新方法，处理命名字段和嵌入字段

## 功能验证

| 验证项 | 结果 |
|--------|------|
| Go 编译通过 | 通过 |
| Docker server 镜像构建 | 通过 |
| go/types 能提取 struct 字段 | 通过 |
| FieldInfo 包含 Name, TypeName, Position, Embedded, Exported, Tag | 通过 |
| IR 转换生成 FIELD 节点 | 通过（代码路径确认） |
| 嵌入字段生成 EMBEDS 边 | 通过（代码路径确认） |
| Tree-sitter 提取 field_declaration | 通过（代码路径确认） |

## 完整端到端验证

需要对一个 Go 项目重新执行分析（upload + analyze），然后在图谱中查看 Field 节点是否出现。
