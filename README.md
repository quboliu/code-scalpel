# Code Scalpel

代码分析工具，用于精确解析和分析源代码结构。

## 快速开始

### 安装

```bash
# 克隆仓库
git clone https://github.com/yourusername/code-scalpel.git
cd code-scalpel

# 安装依赖
go mod download
```

### 用法示例

```bash
go run cmd/scalpel/main.go -- testdata/hash_join_v2.go
go run cmd/scalpel/main.go -type testdata/hash_join_v2.go
go run cmd/scalpel/main.go -method testdata/hash_join_v2.go
go run cmd/scalpel/main.go -struct testdata/hash_join_v2.go
```

## 待办事项

- 并行化处理方法、结构体和函数
  - 结构体启动一个协程，并为每个结构体启动子协程收集方法
  - 函数单独使用一个协程
  - import语句使用一个协程
- 完善单元测试
- 实现代码关系图，将代码从一维转换为二维，用于大模型分析
- 利用d2lang、mermaid、plantuml、graphviz、markmap等工具，生成代码的静态可视化图
- 后台使用PostgreSQL存储基本的JSON和CSV数据
- 将项目改造为使用Kratos的在线微服务，前后端分离
- 梳理函数调用图，区分包域、文档子域和外部导入域，生成非连通图供大模型理解
- 添加slog日志框架
- 实现多协程并行分析多个文件和导入包，提高性能
- 优化整体错误处理
- 为多种语言（Go、C、Python、Java、C++等）应用工厂模式设计
- method_declaration中返回值的提取，是有问题，现在只考虑了parameter_list(以参数列表形式返回)和type_identifier(go中的简单类型, 譬如int, string, float这些)。复杂一些的返回值需要一一适配。并且在设计的时候要低耦合，延展性好，并且能够很好的迁移到c语言，java语言, python语言等其他语言上，还是比较考验我对go代码的设计和掌握的。但是目前我的困境在于，优秀代码看的太少。

## 相关资源

- [go-tree-sitter 文档](https://pkg.go.dev/github.com/tree-sitter/go-tree-sitter@v0.25.0)
- [tree-sitter-go 文档](https://pkg.go.dev/github.com/tree-sitter/tree-sitter-go@v0.23.4/bindings/go)

## 项目结构

```
/code-scalpel/
├── cmd/                           # 命令行工具入口
│   └── scalpel/                   # 主命令
│       └── main.go                # 程序入口点
├── pkg/                           # 主体包
│   ├── analyzer/                  # 代码分析核心功能
│   │   ├── common.go              # 通用分析功能
│   │   ├── go/                    # Go语言分析器
│   │   │   └── analyzer.go        # Go代码分析实现
│   │   └── c/                     # C语言分析器
│   │       └── analyzer.go        # C代码分析实现
│   └── printer/                   # 输出格式化
│       └── tree_printer.go        # 树形结构打印
├── examples/                      # 示例代码
├── bin/                           # 编译后的二进制文件
├── build/                         # 构建相关文件
├── dist/                          # 发布版本
├── tmp/                           # 临时文件
├── logs/                          # 日志文件
├── data/                          # 数据文件
│   ├── cache/                     # 缓存数据
│   ├── output/                    # 输出数据
│   └── samples/                   # 样本数据
├── scripts/                       # 脚本文件
│   └── build.sh                   # 构建脚本
└── docs/                          # 项目文档
```

## 常用命令

### markmap支持

#### 安装markmap
```sh
npm install -g markmap-cli
which markmap
```
#### 使用markmap
```sh
marmap target.md
```

### 包管理

```bash
# 列出所有包路径
go list ./...

# 显示包路径及名称
go list -f '{{.ImportPath}} {{.Name}}' ./...
```

### 测试与格式化

```bash
# 为某个文件生成测试文件
gotests -all -w tidb_parser_v1.go

# 格式化过长代码行
golines -m 80 -w ./pkg/analyzer/go/

# 运行所有测试
go test ./...

# 运行特定函数的测试
go test -run TestGoCodeAnalyzer_countNodeTypes ./pkg/analyzer/go

# 运行特定包的测试
go test ./pkg/analyzer/go
```

## 开发指南

### 代码风格

本项目遵循 [Go 官方代码规范](https://golang.org/doc/effective_go)。

### 贡献流程

1. Fork 本仓库
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add some amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

### VS Code 调试配置

要在 VS Code 中调试带参数的程序，配置 `.vscode/launch.json` 文件：

```json
{
    "version": "0.2.0",
    "configurations": [
        {
            "name": "Launch Scalpel",
            "type": "go",
            "request": "launch",
            "mode": "auto",
            "program": "${workspaceFolder}/cmd/scalpel/main.go",
            "args": [
                "--",
                "/path/to/your/file.go"
            ]
        }
    ]
}
```

## 许可证

版权所有@quboliu。保留所有权利。

本软件及其相关文档为私有和保密资料，其所有权属于版权所有者。未经版权所有者明确的书面许可，不得以任何形式或通过任何手段复制、分发、传播、转载、修改、改编或以其他方式使用本软件的任何部分。