# 03 方案设计

## 候选方案

### 方案 A：只拆小函数

- 做法：把 `replace_range`、template、full document 分支拆成函数，继续直接改 map。
- 优点：改动小。
- 缺点：goal / instructions 的同源关系仍没有一个明确 Module。

### 方案 B：新增 `docAgentPromptDraft`

- 做法：
  - 新增包内私有 struct，持有 `goal` 与 `instructions`。
  - 提供方法叠加 selection、写作范式、full-document prompt。
  - `docAgentInput` 先构造结构化字段，再把 prompt draft 一次性写入 map。
- 优点：Interface 小；prompt 叠加顺序集中；测试面清楚。
- 缺点：需要小幅迁移 `docAgentInput`。

### 方案 C：引入完整 prompt builder 对象

- 做法：把整个 `docAgentInput` 的 map 构造都搬入 builder。
- 优点：可进一步集中。
- 缺点：过大，容易把结构化 input 与 prompt 草稿揉在一起。

## 最终方案

选择方案 B。

`docAgentPromptDraft` 只负责 prompt 字段，不负责 source projects、document、template input 等结构化字段。它的 Depth 来自把多个分支共享的 goal / instructions 不变量集中到一个 Implementation。

## 实施切片

1. 在 `CONTEXT.md` 增补 `Doc Agent prompt draft` 领域词。
2. 新增 `docAgentPromptDraft`、默认构造、selection 叠加、写作范式叠加、full-document 叠加、写入 map 方法。
3. 修改 `docAgentInput` 使用 prompt draft。
4. 增加 `replace_range` + template 的优先级测试。
5. 执行后端和浏览器验证。

## 变更点

- `CONTEXT.md`
- `pkg/api/doccreation/agent_input.go`
- `pkg/api/doccreation/agent_request_test.go`
- `agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 新增 Go 包内私有类型和方法，不跨包暴露。

## 兼容性

- agent skill input key 保持不变。
- prompt 文案保持不变。
- template input 保持不变。
- `replace_range` 继续不走 full-document prompt。

## 回滚方案

- 回滚本任务 commit 即可恢复 `docAgentInput` 直接改 map 的实现。
- 因不改 schema 与公开 Interface，无需数据回滚。

## 验证方案

- `gofmt`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`
- `curl -fsS http://localhost:8080/health`
- `curl -fsS http://192.168.67.3:8080/health`
- `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc`

## 纪律约束

本任务不得执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、`git reset --hard`、清仓式 Git 清理、删卷或删除仓库目录的命令。
