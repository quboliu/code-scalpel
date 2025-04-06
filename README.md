# Code Scalpel

代码分析工具，用于精确解析和分析源代码结构。

## 快速开始

### TODO
- [ ] 方法, 结构体, 函数，是可以启3个goroutine去做的。然后，结构体的最终完成是要等待方法协程的完成。这里面就有一个通信等待的问题。或者说对于每个结构体，我都去启动一个协程去收集方法，然后在提交给对应的结构体协程的同时，也提交给主协成去做总的方法的汇总(这个动作好像意义不大)。   
那实际上就是：   
结构体一个协程，然后结构体自己去启动孙协程来收集方法  
函数一个协程  
import语句一个协程
- [ ] 完善单元测试
- [ ] 形成代码关系图, 让代码由一维编程二维，然后拿去给大模型
- [ ] 根据解析成的代码元数据，利用d2lang, mermaid, plantuml, graphviz, markmap等工具，生成代码的静态可视化图。
- [ ] 可以考虑在后台开一个pg来存储一些基本的json数据, csv数据。
- [ ] 把这个项目改成使用Kratos的在线项目, 可以搞成微服务，前后端分离。
- [ ] 梳理函数之间的调用图, 分为几个域内。本包是一个域，本文档是一个子域, 没一个import的包是都是一个外域内。
那么，本文档内的所有函数就会生成一个非联通的图。这个是很重要的。这个整体的非连通图可以喂给大模型。让大模型更好的理解代码之间的逻辑。
- [ ] 添加日志框架 -- slog
- [ ] 用上多协程的方式来提高性能，并行分析多个文件, 尤其是可以采用并行的方式去分析多个import来的包。
- [ ] 优化整体的错误处理。
- [ ] 这个处理go, c, python, java, c++等语言，感觉是可以用得上工厂模式这种设计模式的。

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
```

## 相关资源

- [go-tree-sitter 文档](https://pkg.go.dev/github.com/tree-sitter/go-tree-sitter@v0.25.0)
- [tree-sitter-go 文档](https://pkg.go.dev/github.com/tree-sitter/tree-sitter-go@v0.23.4/bindings/go)

## 项目结构

```
/Users/quboliu/JieziSpace/code-scalpel/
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
│   └── example01.go               # 示例1
├── bin/                           # 编译后的二进制文件
│   └── .gitkeep                   # 保持目录存在但忽略内容
├── build/                         # 构建相关文件
│   └── .gitkeep                   # 保持目录存在但忽略内容
├── dist/                          # 发布版本
│   └── .gitkeep                   # 保持目录存在但忽略内容
├── tmp/                           # 临时文件
│   └── .gitkeep                   # 保持目录存在但忽略内容
├── logs/                          # 日志文件
│   └── .gitkeep                   # 保持目录存在但忽略内容
├── data/                          # 数据文件
│   ├── cache/                     # 缓存数据
│   │   └── .gitkeep               # 保持目录存在但忽略内容
│   ├── output/                    # 输出数据
│   │   └── .gitkeep               # 保持目录存在但忽略内容
│   └── samples/                   # 样本数据
│       └── .gitkeep               # 保持目录存在但忽略内容
├── scripts/                       # 脚本文件
│   └── build.sh                   # 构建脚本
├── .gitignore                     # Git忽略文件
├── README.md                      # 项目说明
├── go.mod                         # 模块定义
└── go.sum                         # 依赖校验
```

## 常用命令

### 列出所有包路径

```bash
go list ./...
```

### 显示包路径及名称

```bash
go list -f '{{.ImportPath}} {{.Name}}' ./...
```

### 为某个文件生成测试文件
```bash
gotests -all -w tidb_parser_v1.go
```
### 格式化行长度太长的代码
```bash
golines -m 80 -w /Users/quboliu/JieziSpace/code-scalpel/pkg/analyzer/go/
```

### go test的两个典型用法
1. 运行所有测试
```bash
go test ./...
```

2. 运行特定函数的测试
```bash
go test -run TestGoCodeAnalyzer_countNodeTypes ./pkg/analyzer/go
```

3. 运行特定的包
需要指定包所在的路径
```bash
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

要在 VS Code 中调试带参数的程序，需要配置 `.vscode/launch.json` 文件：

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