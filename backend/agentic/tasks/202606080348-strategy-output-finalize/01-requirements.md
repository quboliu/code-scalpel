# 01 需求分析

## 背景

上一刀已把 Strategy Skill 的 runtime vars 构建抽到 `buildSkillRuntimeVars`，`executeCardStrategy` 的前半段更清楚了。但函数后半段仍混着输出收尾逻辑：

- 按 `output_format` 判断 artifact 或 markdown report。
- artifact 输出直接 `SetSuccess`。
- report 输出调用 synthesizer。
- profile card 特殊处理 retry / validate / persist。
- 最终写 session success 与 SSE event。

这批规则属于 strategy 输出收尾契约，不是 step 执行循环本身。

## 目标

- 把 `executeCardStrategy` 后半段输出收尾逻辑抽成独立 Module。
- 保持 artifact / report / profile card 行为不变。
- 让 `executeCardStrategy` 更聚焦：启动 session、执行 steps、交给输出收尾 Module。
- 补测试覆盖 artifact 与普通 report 的分流。

## 非目标

- 不改 profile card 的 retry / validate / persist 细节。
- 不改 `output_format` 枚举。
- 不改数据库结构。
- 不改 API。
- 不改前端。

## 用户故事

- 作为维护者，我希望 `executeCardStrategy` 的主线更短，能快速看到 step 执行循环。
- 作为后续开发者，我希望新增 output format 时，有一个明确的输出收尾位置，而不是继续塞进执行循环里。

## 输入输出

- 输入：session id、project id、strategy、skill、vars、history、stepNum。
- 输出：session 状态与事件已写入；返回最终 metrics status。

## 影响范围

- `pkg/agent/engine.go`：`executeCardStrategy` 调用新输出收尾 Module。
- `pkg/agent` 新文件：承载输出收尾逻辑。
- `pkg/agent` 测试：覆盖 artifact 与 report 输出。

## 风险

- 如果返回的 final status 错误，会影响 metrics 与 profile card 失败标记。
- 如果 artifact 分支事件或结果改变，会影响前端 session 完成判断。
- 如果 report 分支错误处理改变，会影响失败状态与错误事件。

## 验收标准

- `executeCardStrategy` 不再内联 artifact/report/profile card 输出收尾代码。
- 单测覆盖 artifact 直接成功与 report synthesis 成功。
- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- 重建并重启 `server` 容器，API health 通过。
