# Makefile for installing Go development tools

# List of tools to install
TOOLS = \
    github.com/go-delve/delve/cmd/dlv \
    github.com/segmentio/golines \
    github.com/nbedos/gonb \
    github.com/google/gops \
    honnef.co/go/tools/cmd/staticcheck \
    golang.org/x/tools/cmd/goimports \
    github.com/fatih/gomodifytags \
    golang.org/x/tools/gopls \
    github.com/cweill/gotests/gotests \
    github.com/swaggo/swag/cmd/swag \
	github.com/vakenbolt/go-test-report
	github.com/go-chi/docgen@latest
	golang.org/x/tools/cmd/godoc@latest


# 项目相关变量
PROJECT_NAME = code-scalpel
MAIN_PATH = ./cmd/scalpel
BIN_DIR = ./bin
BIN_NAME = scalpel

# Default target to install all tools
install-tools:
	@echo "Installing Go tools..."
	@for tool in $(TOOLS); do \
		echo "Installing $$tool..."; \
		GOPROXY=https://goproxy.cn,direct go install $$tool@latest; \
	done
	@echo "All tools installed."

# Uninstall all tools
uninstall-tools:
	@echo "Uninstalling Go tools..."
	@for tool in $(TOOLS); do \
		echo "Uninstalling $$tool..."; \
		go clean -i $$tool; \
	done
	@echo "All tools uninstalled."

# 运行所有测试
test:
	@echo "运行所有测试..."
	@go test -v ./...

# 运行测试并显示覆盖率统计
test-cover:
	@echo "运行测试并生成覆盖率报告..."
	@go test -coverprofile=coverage.out ./...
	@go tool cover -func=coverage.out

# 运行测试并在浏览器中查看覆盖率报告
test-html:
	@echo "运行测试并在浏览器中查看覆盖率报告..."
	@go test -coverprofile=coverage.out ./...
	@go tool cover -html=coverage.out

# 运行测试并生成 JSON 格式的输出
test-json:
	@echo "运行测试并生成 JSON 格式输出..."
	@go test -json ./... > test-output.json

# 运行特定包的测试
test-pkg:
	@echo "运行指定包的测试，使用方式: make test-pkg PKG=./pkg/analyzer/go"
	@go test $(PKG)

# 运行测试并检查竞态条件
test-race:
	@echo "运行测试并检查竞态条件..."
	@go test -race ./...

# 生成测试文件
gen-test:
	@echo "为指定文件生成测试，使用方式: make gen-test FILE=./pkg/analyzer/go/tidb_parser_v1.go"
	@gotests -all -w $(FILE)

# 构建项目
build:
	@echo "构建项目..."
	@mkdir -p $(BIN_DIR)
	@go build -o $(BIN_DIR)/$(BIN_NAME) $(MAIN_PATH)
	@echo "构建完成: $(BIN_DIR)/$(BIN_NAME)"

# 运行项目
run:
	@echo "运行项目..."
	@go run $(MAIN_PATH)/main.go -- $(ARGS)

example:
	@echo "运行样例文件..."
	@go run $(MAIN_PATH)/main.go -- /Users/quboliu/JieziSpace/CodingRoom/codestudylab/tidb/pkg/executor/join/hash_join_v2.go
	
# 安装项目到 GOPATH/bin
install:
	@echo "安装项目到 GOPATH/bin..."
	@go install $(MAIN_PATH)
	@echo "安装完成"

# 清理构建产物
clean:
	@echo "清理构建产物..."
	@rm -rf $(BIN_DIR)
	@rm -f coverage.out test-output.json
	@echo "清理完成"

# 运行项目并分析特定文件
analyze:
	@echo "分析指定文件，使用方式: make analyze FILE=/path/to/file.go"
	@go run $(MAIN_PATH)/main.go -- $(FILE)

# 格式化代码
fmt:
	@echo "格式化代码..."
	@goimports -w .
	@golines -w .
	@echo "格式化完成"

# 静态代码检查
lint:
	@echo "运行静态代码检查..."
	@staticcheck ./...

.PHONY: install-tools uninstall-tools test test-cover test-html test-json test-pkg test-race gen-test build run install clean analyze fmt lint