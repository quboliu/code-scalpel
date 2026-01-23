# Go Code Scalpel - 代码解析器

一个基于 Go 官方工具链的静态分析工具，用于解析 Go 项目并提取语义信息。

## 功能特性

- ✅ 使用 Go 官方工具链（`go/packages`、`go/ssa`、`go/callgraph`）
- ✅ 提取结构体、接口、函数、方法等类型信息
- ✅ 构建调用图（支持 CHA/RTA/Static 算法）
- ✅ **9 种输出格式**：
  - 分析结果：Text, JSON
  - 调用图：JSON-CG, CSV, RDF/Turtle, Digraph, Template, DOT
  - 拆分/过滤：DOT-by-Package, DOT-Depth
- ✅ 调用图拆分（按包拆分 / 深度过滤）
- ✅ 完整的位置信息和签名

## 快速开始

### 安装依赖

```bash
go mod tidy
```

### 基本使用

```bash
# 文本摘要
go run main.go -dir /path/to/project -format text

# 完整 JSON 输出
go run main.go -dir /path/to/project -format json -output result.json

# 调用图 JSON
go run main.go -dir /path/to/project -format json-cg -output callgraph.json

# CSV 表格
go run main.go -dir /path/to/project -format csv -output callgraph.csv

# RDF/Turtle 三元组
go run main.go -dir /path/to/project -format rdf -output callgraph.rdf

# Digraph 格式
go run main.go -dir /path/to/project -format digraph -output callgraph.digraph

# 人类可读模板
go run main.go -dir /path/to/project -format template -output report.txt

# DOT 调用图
go run main.go -dir /path/to/project -format dot -output callgraph.dot

# 按包拆分调用图 (适合大型项目)
go run main.go -dir /path/to/project -format dot-by-package -split-dir pkg_graphs

# 深度过滤调用图 (追踪特定函数)
go run main.go -dir /path/to/project -format dot-depth -max-depth 3 -entry "Unmarshal" -output unmarshal.dot
```

### 命令行参数

- `-dir`: 目标项目路径（默认: `.`）
- `-pattern`: 包模式（默认: `./...`）
- `-format`: 输出格式 `json|text|dot`（默认: `text`）
- `-output`: 输出文件路径（默认: stdout）
- `-algorithm`: 调用图算法 `cha|rta|static`（默认: `cha`）
- `-indent`: JSON 格式是否缩进（默认: true）

## 示例输出

### Text 格式
```
Statistics:
  Packages:   1
  Structs:    24
  Interfaces: 4
  Functions:  221
  Call Edges: 44442
```

### JSON 格式
包含完整的结构化数据，包括类型信息、函数签名、位置等。

### DOT 格式
可用 Graphviz 可视化：
```bash
dot -Tpng callgraph.dot -o callgraph.png
```

## 项目结构

```
├── analyzer/          # 核心分析器
│   ├── loader.go      # 包加载
│   ├── ssa_builder.go # SSA 构建
│   ├── callgraph.go   # 调用图
│   └── collector.go   # 数据收集
├── formatter/         # 输出格式化
│   ├── json.go
│   ├── text.go
│   └── dot.go
└── main.go           # CLI 入口
```

## 技术栈

- `golang.org/x/tools/go/packages` - 包加载
- `golang.org/x/tools/go/ssa` - SSA 中间表示
- `golang.org/x/tools/go/callgraph` - 调用图构建
- `go/types` - 类型检查
- `go/ast` + `go/token` - AST 解析

## License

MIT
