# 04 验证记录

## 后端定向验证

命令：

```bash
GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/runtimeconfig ./pkg/api/agent ./pkg/agent/tools/drawtools
```

结果：通过。

覆盖：

- `runtimeconfig`：`Diagram.DrawioLayoutMode` 默认 `direct`，可持久化 `ir_graphviz`，非法枚举拒绝。
- `agent config API`：`GET /agent/config` 返回 `diagram`，`PUT /agent/config/diagram` 可更新，非法值返回 400。
- `drawtools`：
  - direct XML 校验覆盖 well-formed XML、`mxGraphModel/root`、base cell、重复 id、vertex geometry、edge 引用、重叠 warning。
  - direct 生成校验失败后 repair 一次成功。
  - `cell_patches` 三节点样式/文字修改成功，未命中的 n2/n5/n10 cell 块逐字节不变。
  - `ir_graphviz` 配置下旧 IR+Graphviz 路径仍触发并返回 `ir`。

关键回归 verbose：

```bash
GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/agent/tools/drawtools -run 'TestGenerateSourceToolDrawioDirectRepairsXML|TestModifySourceToolDrawioCellPatchesPreserveUnpatchedCells|TestGenerateSourceToolDrawioUsesIRRepairAndRenderer' -v
```

结果：通过。该命令明确跑到了 direct 生成、`cell_patches` 局部修改、旧 IR 模式三条关键路径。

## 后端全量构建/测试

命令：

```bash
GOCACHE=/tmp/code-scalpel-go-build go build ./...
```

结果：退出码 0，通过。环境额外输出只读 module cache stat 警告：

```text
go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/...: read-only file system
```

命令：

```bash
GOCACHE=/tmp/code-scalpel-go-build go test ./...
```

结果：未能全绿，失败点是既有测试 `pkg/api/project.TestGitHubSourceImporterImportsDefaultBranchZipball` 在 `httptest.NewServer` 监听本地端口时被沙箱拒绝：

```text
panic: httptest: failed to listen on a port: listen tcp6 [::1]:0: socket: operation not permitted
```

该失败与本任务改动包无关，属于当前沙箱禁止本地 socket 监听的环境限制。

补充命令：

```bash
GOCACHE=/tmp/code-scalpel-go-build go list ./... | grep -v '^github.com/quboliu/code-scalpel/backend/pkg/api/project$' | xargs env GOCACHE=/tmp/code-scalpel-go-build go test
```

结果：通过。除受端口监听限制的 `pkg/api/project` 外，其余包全量测试通过。

## 前端验证

命令：

```bash
npx tsc --noEmit
```

结果：通过。

命令：

```bash
npx vitest run
```

结果：通过，9 个 test files / 40 个 tests 全部通过。

## 真实端到端验证状态

本轮没有完成真实 HTTP server / 浏览器端到端验证，原因如下：

- 当前沙箱禁止本地监听端口，`go test ./...` 中既有 `httptest.NewServer` 已复现 `socket: operation not permitted`。
- 用户明确要求不要重启部署容器；`frontend-verify` 技能打的是 live 部署，未部署本地改动时无法验证本次 UI 变更。
- 当前环境没有可用的真实 HTTP server + 数据库 + LLM 调用链来执行 `generate_diagram_source` 的生产级端到端请求。

已完成的替代验证：

- 代码级工具调用测试模拟真实 `generate_diagram_source` direct 路径，使用 10 个节点的 drawio XML，确认校验/repair 通过。
- 代码级工具调用测试模拟“框选 3 个节点改颜色”，确认走 `cell_patches`，且未命中节点的完整 XML cell 块逐字节不变。
- 代码级工具调用测试确认 `ir_graphviz` 模式仍触发旧 IR+Graphviz 路径并返回 `ir`。

未完成项需要在可监听本地端口或已部署测试环境中补做：

- 通过真实 HTTP/Agent 工具调用生成 10+ 节点 drawio 图。
- 把生成 XML 导入 drawio UI 做真实打开验证。
- 通过真实浏览器验证 TACK drawio 模式切换卡片。
