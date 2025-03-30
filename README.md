### 用法样例
go run ./tidb_hash_join_parser_v1.go -- /Users/quboliu/JieziSpace/CodingRoom/codestudylab/tidb/pkg/executor/join/hash_join_v2.go

### 相关链接
https://pkg.go.dev/github.com/tree-sitter/go-tree-sitter@v0.25.0
https://pkg.go.dev/github.com/tree-sitter/tree-sitter-go@v0.23.4/bindings/go

### 文件结构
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

### 一些命令

用于罗列所有包的路径
```sh
go list ./...
```

不仅显示所有的包路径，还会显示每个包的名称
```sh
go list -f '{{.ImportPath}} {{.Name}}' ./...
```