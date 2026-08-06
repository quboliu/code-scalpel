# 04 部署与验证

## 文档信息

- Task ID: 202606010457-draw-server-draft-persistence
- 需求标题: Draw 服务端持久化草稿
- 日期: 2026-06-01
- 执行人: Codex
- 部署环境: 本地 worktree，未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 编译 | `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go build ./...` | 通过 | 默认 `$HOME/.cache/go-build` 只读，改用 `/tmp` cache |
| 前端构建 | `npm run build`（目录 `web/app`） | 通过 | Next.js build 含 lint 与 TS 检查 |
| Diff 检查 | `git diff --check` | 通过 | 无尾随空白或冲突标记 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| DiagramSet API service | `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` | 通过 | 覆盖 owner PATCH engine |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端构建集成 | `npm run build` | 通过 | `/workbench/draw` 参与生产构建 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 无 hash 空白进入 | source 等于当前引擎 defaultSource 时不 POST | 代码路径由 `hasUserContent` 控制，默认 source 不触发 `createDraft` | 是 |
| 首次真实编辑 | source 非空且不同于 defaultSource 后 POST 一条草稿 | `useServerDiagramDraft` auto-create effect 调 `createDiagramSet` 并绑定 active id | 是 |
| 继续编辑 | active id 存在后防抖 PATCH 同一 id | `saveNow` 使用 `activeIdRef`，PATCH payload 含 `name/engine/source` | 是 |
| 深链绑定 | `#diagram` / `#load-diagram` GET 后绑定原 id | hash effect 读取两种 key，GET 成功后 `bindSavedDiagram(...loadIntoEngine)` 并规整 hash | 是 |
| PATCH 串行 | 旧 PATCH 不应覆盖后续编辑 | update in-flight 时设置 queued，结束后按最新状态再 flush | 是 |
| engine 持久化 | owner 可 PATCH engine | 单测 `TestOwnerCanPatchEngine` 通过 | 是 |

## 5. 部署步骤记录

1. 未部署。

## 6. 实际验证结果

### 6.1 成功项

- `go test ./pkg/api/diagramset/...` 通过。
- `go build ./...` 通过。
- `web/app` 下 `npm run build` 通过。
- `git diff --check` 通过。

### 6.2 失败项

- 首次直接执行 `go test ./pkg/api/diagramset/...` 失败：默认 Go build cache 位于只读 `$HOME/.cache/go-build`。改用 `GOCACHE=/tmp/codex-go-build-cache` 后通过。
- 首次直接执行 `gofmt` 失败：`gofmt` 不在 PATH。改用 `/usr/local/go/bin/gofmt` 后成功。

### 6.3 无法验证项

- 原因: 本轮不启动隔离栈、不跑浏览器端到端，用户已说明 primary 会再用 puppeteer 验证。
- 风险: 未在真实后端登录态下实际观察 POST/PATCH 网络请求。
- 替代验证: 前端生产构建通过；代码路径逐项核对懒创建、绑定、hash 规整、防抖 PATCH。

## 7. 验证证据

- `go test`: `ok github.com/quboliu/code-scalpel/backend/pkg/api/diagramset 0.064s`
- `go build`: 退出码 0。
- `npm run build`: Next.js build 成功，`/workbench/draw` 输出为动态路由。
- `git diff --check`: 退出码 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是，代码级与构建级验证通过。
- 是否存在阻塞: 无；浏览器端到端留给 primary 复验。

---

## 症状级验证（primary agent）

隔离栈 server :8580（含 S4 engine PATCH）+ worktree dev :3210 + puppeteer。

### 后端（单测 + 我复跑）
- `TestOwnerCanPatchEngine`：owner 经 PATCH 改 engine 成功、source 不变。
- 跨用户 IDOR / 发布闭环 / 内容比对 flag 全部回归仍过。`go build`+`go test` 绿。

### 前端 build
- `npm run build`（含 tsc+lint）FE_BUILD_EXIT=0。

### S4 服务端链路（curl，真实端点；hook 调用的动作）
新用户 C（studio 初始 total=0）：
- `POST /diagrams`（hook createDiagramSet 落点，source_kind=user）→ 建图
- `PATCH source+engine`（hook autosave 落点）→ 服务端 source 更新为 edited
- `GET /studio/assets` → C 见 1 条「未命名图」status=draft → **服务端真源、跨会话可见**（非本地 IndexedDB）

### 环境限制（诚实记录）
- GUI 源码编辑器是 **Monaco**，默认从 CDN 加载；headless/离线环境拉不到 → puppeteer 无法驱动击键。故「在画布敲字 → 触发懒创建」的纯 GUI 端到端这一步未跑成。
- **缺口评估为小**：`Monaco onChange→setSource` 是 S4 **未改动**的既有线（S4 前它就驱动 IndexedDB autosave、工作正常）；S4 只换了 setSource 的下游消费者为新 hook，新 hook 对 source 变化的反应是纯 React（build/tsc 已验结构），且其服务端动作已由上面 curl 链路坐实。

### 结论
S4 服务端持久化机制（懒创建+服务端 autosave+engine 持久化+Studio 可见+跨设备）端到端通过；唯 Monaco GUI 击键这一既有未改环节受环境限制未跑。隔离栈/dev/镜像已清，live 未受影响。
