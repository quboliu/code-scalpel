# 项目重构实施计划：M1 - 项目结构重组

## 目标描述

将现有的单体 CLI 工具 (`code-scalpel`) 重构为可扩展的包结构，支持 **Go 和 Java** 两种语言的静态分析，为后续 SaaS 平台化做准备。

## User Review Required

> [!IMPORTANT]
> **Module 路径变更**: 计划将 module 路径从 `github.com/quboliu/code-scalpel/backend` 更新为更简洁的 `github.com/quboliu/code-scalpel`，这与 REFACTORING_PLAN.md 中的 `github.com/org/code-scalpel` 保持一致的风格。如果您希望保留原有路径或使用其他名称，请告知。

> [!NOTE]
> 本次重构执行 **扩展版 M1 里程碑**，包括：
> - 项目结构重组
> - Go 分析器迁移
> - **新增简单的 Java 静态分析器**

---

## 命名规范说明

本计划遵循企业级 Go 项目的命名惯例，参考以下知名开源项目：

| 项目 | 命名示例 | 说明 |
|------|----------|------|
| Kubernetes | `pkg/printers/`, `pkg/registry/` | 功能导向的清晰命名 |
| Grafana | `pkg/services/`, `pkg/infra/` | 分层架构命名 |
| Prometheus | `pkg/discovery/`, `pkg/storage/` | 领域驱动命名 |

**本项目命名决策**：
- `pkg/exporter/` - 输出格式化器（遵循 Prometheus exporter 命名惯例）
- `pkg/analyzer/golang/` - Go 语言分析器
- `pkg/analyzer/java/` - Java 语言分析器
- `web/visualizer/` - 知识图谱可视化前端

---

## Proposed Changes

### Core Directory Structure

新的目录结构将遵循 Go 项目标准布局，支持多语言分析：

```
code-scalpel/
├── cmd/                          # 可执行程序入口
│   ├── cli/                      # CLI 工具（原 main.go）
│   │   └── main.go
│   ├── server/                   # Core API 服务器 (placeholder)
│   │   └── main.go
│   ├── worker-go/                # Go 分析 Worker (placeholder)
│   │   └── main.go
│   └── worker-java/              # Java 分析 Worker (placeholder)
│       └── main.go
├── pkg/                          # 公共可导入包
│   ├── analyzer/                 # 分析器（按语言分组）
│   │   ├── golang/               # Go 语言分析器
│   │   │   ├── callgraph.go
│   │   │   ├── collector.go
│   │   │   ├── loader.go
│   │   │   └── ssa_builder.go
│   │   ├── java/                 # Java 语言分析器 [NEW]
│   │   │   ├── parser.go         # Java 源码解析
│   │   │   ├── collector.go      # 类/方法/调用收集
│   │   │   └── types.go          # Java 类型定义
│   │   └── common/               # 跨语言共享定义 [NEW]
│   │       └── types.go          # 通用分析结果类型
│   ├── graph/                    # 图数据相关
│   │   ├── model/                # 图数据结构定义
│   │   └── neo4j/                # Neo4j 客户端 (placeholder)
│   ├── exporter/                 # 输出格式化器（原 formatter）
│   │   ├── exporter.go           # 接口定义
│   │   ├── json.go               # JSON 格式导出
│   │   ├── csv.go                # CSV 格式导出
│   │   ├── dot.go                # DOT 格式导出
│   │   └── ...
│   ├── storage/                  # 存储抽象层
│   │   └── s3/                   # S3/MinIO 客户端 (placeholder)
│   ├── queue/                    # 任务队列抽象 (placeholder)
│   └── api/                      # HTTP Handler (placeholder)
├── internal/                     # 内部实现（不可外部导入）
│   └── version/                  # 版本信息
│       └── version.go
├── proto/                        # Protobuf 定义 (placeholder)
│   └── ir/
│       └── v1/
├── web/                          # 前端相关
│   └── visualizer/               # 知识图谱可视化前端
│       ├── index.html
│       ├── index.css
│       └── index.js
├── deployments/                  # 部署配置
│   ├── docker/
│   └── k8s/
├── scripts/                      # 构建与部署脚本
├── testdata/                     # 测试数据
│   ├── go/                       # Go 测试用例
│   └── java/                     # Java 测试用例 [NEW]
├── sample_project/               # 示例项目（保持原位置）
├── go.mod
├── go.sum
├── README.md
├── REFACTORING_PLAN.md
└── Makefile                      # 新增：构建任务
```

---

### Component: CLI Entry Point

将原有的 `main.go` 迁移到 `cmd/cli/`，并添加语言选择支持。

#### [NEW] [main.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/cmd/cli/main.go)
- 创建 CLI 入口，支持 Go 和 Java 分析
- 添加 `-lang` 参数选择分析语言（默认 `go`）
- 更新 import 路径使用新的包位置
- 添加版本信息显示功能

#### [DELETE] [main.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/main.go)
- 删除根目录的原 `main.go`

---

### Component: Go Analyzer Package

将 `analyzer/` 迁移到 `pkg/analyzer/golang/`，使其可独立导入。

#### [NEW] [loader.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/golang/loader.go)
- 从 `analyzer/loader.go` 迁移，更新 package 名为 `golang`

#### [NEW] [ssa_builder.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/golang/ssa_builder.go)
- 从 `analyzer/ssa_builder.go` 迁移

#### [NEW] [callgraph.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/golang/callgraph.go)
- 从 `analyzer/callgraph.go` 迁移

#### [NEW] [collector.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/golang/collector.go)
- 从 `analyzer/collector.go` 迁移

#### [DELETE] analyzer/ directory
- 完成迁移后删除旧的 `analyzer/` 目录

---

### Component: Java Analyzer Package [NEW]

新增 Java 静态分析器，使用 Tree-sitter 进行源码解析。

> [!TIP]
> **技术选型**: 使用 [go-tree-sitter](https://github.com/smacker/go-tree-sitter) 库进行 Java 源码解析。相比调用外部 Java 工具，这种纯 Go 实现部署更简单，无需 JDK 环境依赖。

#### [NEW] [parser.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/java/parser.go)
- 使用 tree-sitter-java 解析 Java 源文件
- 提取类、接口、方法、字段定义
- 提取方法调用关系

#### [NEW] [collector.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/java/collector.go)
- 收集 Java 项目的分析结果
- 构建调用图数据结构
- 生成与 Go 分析器兼容的输出格式

#### [NEW] [types.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/java/types.go)
- Java 特定的类型定义
  - `ClassInfo` - 类信息
  - `MethodInfo` - 方法信息
  - `FieldInfo` - 字段信息
  - `JavaCallGraph` - Java 调用图

**Java 分析器功能范围（简单版）**：
- ✅ 解析 `.java` 文件
- ✅ 提取类/接口定义（名称、修饰符、位置）
- ✅ 提取方法定义（签名、修饰符、位置）
- ✅ 提取方法调用关系
- ✅ 提取继承/实现关系
- ❌ 不支持：类型推断、泛型解析、跨模块分析（后续扩展）

---

### Component: Common Analyzer Types [NEW]

跨语言共享的类型定义，确保输出格式一致。

#### [NEW] [types.go](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/pkg/analyzer/common/types.go)
```go
package common

// AnalysisResult 统一的分析结果格式
type AnalysisResult struct {
    Language   string
    Packages   []*PackageInfo
    CallGraph  *CallGraphInfo
    Statistics Statistics
}

// Analyzer 分析器接口
type Analyzer interface {
    Analyze(dir string, pattern string) (*AnalysisResult, error)
    Language() string
}
```

---

### Component: Exporter Package

将 `formatter/` 迁移到 `pkg/exporter/`，遵循 Prometheus 等项目的导出器命名惯例。

#### [NEW] pkg/exporter/ directory
以下文件迁移自 `formatter/`：
- `exporter.go` - 接口定义（原 `formatter.go`）
- `json.go` - JSON 格式导出
- `callgraph_json.go` - 调用图 JSON 导出
- `csv.go` - CSV 格式导出
- `triple_csv.go` - 三元组 CSV 导出
- `cytoscape.go` - Cytoscape.js 格式导出
- `rdf.go` - RDF/Turtle 格式导出
- `digraph.go` - digraph 格式导出
- `template.go` - 模板格式导出
- `text.go` - 文本格式导出
- `dot.go` - DOT 格式导出
- `dot_split.go` - DOT 拆分格式导出

#### [DELETE] formatter/ directory
- 完成迁移后删除旧的 `formatter/` 目录

---

### Component: Web Visualizer

将 `kg-visualizer/` 迁移到 `web/visualizer/`。

#### [NEW] web/visualizer/ directory
- `index.html`
- `index.css`
- `index.js`

#### [DELETE] kg-visualizer/ directory
- 完成迁移后删除

---

### Component: Placeholder Directories

为后续开发预留的目录结构：

#### [NEW] cmd/server/main.go
```go
// Placeholder for Core API server
package main

func main() {
    // TODO: Implement Core API server (M4)
    panic("not implemented")
}
```

#### [NEW] cmd/worker-go/main.go
```go
// Placeholder for Go Analysis Worker
package main

func main() {
    // TODO: Implement Go Worker (M3)
    panic("not implemented")
}
```

#### [NEW] cmd/worker-java/main.go
```go
// Placeholder for Java Analysis Worker
package main

func main() {
    // TODO: Implement Java Worker (M3)
    panic("not implemented")
}
```

#### [NEW] pkg/graph/model/.gitkeep
#### [NEW] pkg/graph/neo4j/.gitkeep
#### [NEW] pkg/storage/s3/.gitkeep
#### [NEW] pkg/queue/.gitkeep
#### [NEW] pkg/api/.gitkeep
#### [NEW] internal/version/version.go
#### [NEW] proto/ir/v1/.gitkeep
#### [NEW] deployments/docker/.gitkeep
#### [NEW] deployments/k8s/.gitkeep
#### [NEW] scripts/.gitkeep
#### [NEW] testdata/java/.gitkeep

---

### Component: Build Configuration

#### [MODIFY] [go.mod](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/go.mod)
- 更新 module 名称（如用户同意）
- 添加 tree-sitter 依赖：
  ```
  github.com/smacker/go-tree-sitter
  github.com/smacker/go-tree-sitter/java
  ```
- 保持 Go 版本和现有依赖

#### [NEW] [Makefile](file:///home/quboliu/JieziSpace/quboliu/code-scalpel/Makefile)
- 添加 `build`, `test`, `lint`, `clean` 等目标
- 支持构建所有 cmd 下的可执行文件
- 添加 `analyze-go` 和 `analyze-java` 快捷命令

---

## Verification Plan

### Automated Tests

```bash
# 1. 确保代码可编译
go build ./...

# 2. 运行所有测试
go test ./...

# 3. Go 分析功能验证
go run ./cmd/cli -lang=go -dir=./sample_project -pattern=./... -format=text

# 4. Java 分析功能验证
go run ./cmd/cli -lang=java -dir=./testdata/java -format=text

# 5. 检查循环依赖
go list -f '{{.ImportPath}}: {{join .Imports ", "}}' ./...
```

### Manual Verification

1. **CLI 功能保持完整**
   - Go: 使用 `sample_project` 验证所有输出格式仍可正常工作
   - Java: 使用 `testdata/java` 验证基本分析功能

2. **包可独立导入**
   - 验证 `pkg/analyzer/golang` 可被外部项目导入使用
   - 验证 `pkg/analyzer/java` 可被外部项目导入使用
   - 验证 `pkg/exporter` 可被外部项目导入使用

3. **Web Visualizer 可用性**
   - 在浏览器中打开 `web/visualizer/index.html`
   - 验证 Go 和 Java 分析结果都能正确可视化

---

## Implementation Order

1. **创建目录结构** - 创建所有新目录和 placeholder 文件
2. **迁移 Go 分析器代码** - `analyzer/` → `pkg/analyzer/golang/`
3. **创建通用类型** - `pkg/analyzer/common/types.go`
4. **实现 Java 分析器** - `pkg/analyzer/java/`
5. **迁移导出器代码** - `formatter/` → `pkg/exporter/`
6. **迁移 CLI** - `main.go` → `cmd/cli/main.go`（支持多语言）
7. **迁移可视化前端** - `kg-visualizer/` → `web/visualizer/`
8. **更新 Go Module** - 更新 go.mod 和所有 import 路径
9. **添加 Java 测试数据** - `testdata/java/`
10. **创建 Makefile** - 添加构建任务
11. **清理旧目录** - 删除原始目录
12. **验证** - 运行测试和手动验证

---

## Java 分析器技术细节

### Tree-sitter 解析示例

```go
// pkg/analyzer/java/parser.go
package java

import (
    sitter "github.com/smacker/go-tree-sitter"
    "github.com/smacker/go-tree-sitter/java"
)

type Parser struct {
    parser *sitter.Parser
}

func NewParser() *Parser {
    parser := sitter.NewParser()
    parser.SetLanguage(java.GetLanguage())
    return &Parser{parser: parser}
}

func (p *Parser) Parse(sourceCode []byte) (*sitter.Tree, error) {
    return p.parser.ParseCtx(context.Background(), nil, sourceCode)
}
```

### 提取的信息

| 节点类型 | 提取内容 |
|----------|----------|
| `class_declaration` | 类名、修饰符、继承关系 |
| `interface_declaration` | 接口名、修饰符 |
| `method_declaration` | 方法名、参数、返回类型 |
| `method_invocation` | 调用者、被调用方法、参数 |
| `field_declaration` | 字段名、类型、修饰符 |
