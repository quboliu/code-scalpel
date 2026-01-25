# Code Scalpel 功能汇总

**版本**: ad15342  
**更新日期**: 2026-01-25

---

## 项目简介

Code Scalpel 是一个基于 Go 构建的静态代码分析平台，支持多语言代码分析、调用图生成和语义信息提取。

---

## 核心功能

### 1. CLI 分析工具

**二进制文件**: `bin/code-scalpel`

#### 支持的语言
| 语言 | 参数 | 分析能力 |
|-----|------|---------|
| Go | `-lang=go` | 包、结构体、接口、函数、调用图 |
| Java | `-lang=java` | 包、类、方法、字段 |

#### 支持的输出格式

| 格式 | 参数 | 说明 | 用途 |
|-----|------|------|------|
| text | `-format=text` | 人类可读摘要 | 快速预览 |
| json | `-format=json` | 完整 JSON 数据 | 程序化处理 |
| csv | `-format=csv` | 调用图 CSV | 电子表格分析 |
| cytoscape | `-format=cytoscape` | Cytoscape.js JSON | 交互式可视化 |
| dot | `-format=dot` | Graphviz DOT | 静态可视化 |
| ir | `-format=ir` | 标准 IR 摘要 | 语言无关分析 |
| ir-json | `-format=ir-json` | 标准 IR JSON | 下游处理 |

#### 调用图算法 (Go only)
| 算法 | 参数 | 特点 |
|-----|------|------|
| CHA | `-algorithm=cha` | 类层次分析，速度快 |
| RTA | `-algorithm=rta` | 快速类型分析，更精确 |
| Static | `-algorithm=static` | 静态分析，最精确 |

#### 使用示例
```bash
# Go 分析
./bin/code-scalpel -lang=go -dir=/path/to/project -format=json -output=result.json

# Java 分析  
./bin/code-scalpel -lang=java -dir=/path/to/java -format=text

# 调用图可视化
./bin/code-scalpel -lang=go -dir=. -format=dot -output=callgraph.dot
dot -Tpng callgraph.dot -o callgraph.png
```

---

### 2. API 服务器

**二进制文件**: `bin/server`  
**默认端口**: 8080

提供 RESTful API 用于:
- 用户认证 (JWT)
- 项目管理
- 分析任务提交
- 结果查询

**依赖服务**:
- PostgreSQL (数据持久化)
- Neo4j (知识图谱存储)
- MinIO (文件存储)

---

### 3. 分析 Worker

| Worker | 二进制文件 | 功能 |
|--------|-----------|------|
| Go Worker | `bin/worker-go` | 执行 Go 代码分析任务 |
| Java Worker | `bin/worker-java` | 执行 Java 代码分析任务 |

---

### 4. 标准中间表示 (IR)

语言无关的代码分析结果格式，便于跨语言处理。

**节点类型**:
- PACKAGE
- STRUCT / CLASS
- INTERFACE
- FUNCTION / METHOD
- FIELD

**边类型**:
- CONTAINS (包含关系)
- DEFINES (定义关系)
- CALLS (调用关系)
- IMPLEMENTS (实现关系)

---

## 项目结构

```
code-scalpel/
├── cmd/                    # 入口程序
│   ├── cli/               # CLI 工具
│   ├── server/            # API 服务器
│   ├── worker-go/         # Go 分析 Worker
│   └── worker-java/       # Java 分析 Worker
├── pkg/                   # 公共包
│   ├── analyzer/          # 代码分析器
│   │   ├── golang/       # Go 分析器
│   │   ├── java/         # Java 分析器
│   │   └── common/       # 公共接口
│   ├── exporter/         # 输出格式化
│   ├── ir/               # 中间表示
│   ├── api/              # REST API 处理
│   ├── graph/            # 图数据库客户端
│   └── storage/          # 对象存储客户端
├── internal/             # 内部包
├── deployments/          # 部署配置
│   └── docker-compose.yml
├── web/                  # 前端应用
├── sample_project/       # Go 测试项目
└── testdata/             # 测试数据
    └── java/             # Java 测试文件
```

---

## 快速开始

### 安装
```bash
# 克隆项目
git clone <repo_url>
cd code-scalpel

# 安装依赖
go mod tidy

# 构建
make build
```

### CLI 使用
```bash
# 分析 Go 项目
./bin/code-scalpel -lang=go -dir=./your-project -format=text

# 分析 Java 项目
./bin/code-scalpel -lang=java -dir=./your-java-src -format=json
```

### 服务端部署
```bash
# 启动基础设施
make docker-up

# 运行服务器
make run-server
```

---

## 技术栈

| 组件 | 技术 |
|-----|------|
| 语言 | Go 1.25 |
| Go 分析 | golang.org/x/tools (packages/ssa/callgraph) |
| Java 分析 | Tree-sitter |
| API 框架 | Gin |
| 数据库 | PostgreSQL 16 |
| 图数据库 | Neo4j 5 |
| 对象存储 | MinIO |
| 容器化 | Docker Compose |

---

## 性能参考

测试项目: gopkg.in/yaml.v3 (13 个 Go 文件)

| 指标 | 数值 |
|-----|------|
| 分析时间 | ~3 秒 |
| 包数量 | 1 |
| 结构体 | 24 |
| 接口 | 4 |
| 函数 | 221 |
| 调用边 | 44,442 |
| JSON 输出 | 6.7MB |
