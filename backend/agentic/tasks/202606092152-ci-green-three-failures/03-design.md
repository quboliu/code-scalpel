# 03 设计 — 三个根本解（禁绕过，见 feedback_root_cause_no_workaround）

## Slice 1 — Go Lint：升级 golangci-lint v1→v2 + 迁移配置
根因：v1.64.8（go1.24 构建）是 v1 末代，无法支持 go1.25+ 项目。**根本解 = 上 v2**（v2.12.2 用新 go
构建，原生支持 go1.25/1.26），而非绕过版本门。
- `golangci-lint migrate` 把 `.golangci.yml` v1→v2 格式（linters-settings→linters.settings、
  去除 v2 已并入的 gosimple/exportloopref 等）。
- ci.yml `golangci-lint-action` 的 `version: latest` → pin `version: v2.12.2`（防漂移）。
- v2 若暴露新真实 findings → 逐个修（真实问题，不 disable 规则）。
- 本地用 v2.12.2 跑通后才提交。

## Slice 2 — Frontend：补正式 eslint 配置 + 真正修 3 个条件 hook
根因：① 无 eslint 配置文件；② `React.useId` 条件调用违反 rules-of-hooks（真实 bug：条件调用 hook
破坏 hook 顺序）。
- 新增 `web/app/.eslintrc.json`：`extends: next/core-web-vitals`（正式接入 next 既有 lint）。
- 修 input.tsx / select.tsx / textarea.tsx：把 `React.useId()` 从条件表达式提到组件顶层无条件调用
  （标准 React 写法：`const generatedId = React.useId(); const id = idProp ?? generatedId;`）。
- exhaustive-deps warning 不致 fail，但顺手核查是否真实缺依赖。

## Slice 3 — Go Test：修 broadcaster 迟到订阅者丢终止事件（真实产品 bug）
根因：`broadcaster.Subscribe` 不处理"会话已终止"——RunAnalyze 异步起，迟到订阅者错过 session_done
则永阻。生产 SSE 同病。**根本解 = broadcaster 记住终止事件，迟到订阅者立即补发**，而非测试加超时。
- broadcaster 加 `terminal map[uuid.UUID]Event`（有界，LRU/容量上限防泄漏）；`emit` 遇 session_done/
  error 记录之。
- `Subscribe` 注册后，若该 session 已有 terminal，立即把它 push 进新 channel（buffered 非阻塞）。
- terminal 生命周期：容量上限淘汰最旧（覆盖 RunAnalyze→Subscribe 的毫秒级窗口；极晚订阅不补发=可接受）。
- 新增针对"先跑完再订阅"的确定性测试（强制竞态：RunAnalyze 后 sleep 再 Subscribe，断言仍收到 session_done）。

## 实施顺序与验证
独立三 slice，各自本地验证：
1. golangci-lint v2.12.2 本地 `run` 绿。
2. `cd web/app && npm run lint` 绿。
3. `go test -race ./pkg/agent/`（含新竞态测试）绿。
全绿后一次提交，push → CI 6 job 全绿（自托管）收尾。

## 回滚
各 slice 独立可 revert。CI 配置/前端/后端互不耦合。
