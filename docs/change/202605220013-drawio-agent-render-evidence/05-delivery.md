# 交付总结与闭环

## 文档信息

- Task ID: 202605220013-drawio-agent-render-evidence
- 日期: 2026-05-22

## 改了什么

- 在 AIChat 发送 draw-agent 请求前判断当前 source 是否等于该引擎默认占位 source。
- 如果是默认占位 source，则向后端提交空 source，让后端按“新图生成”处理。
- 如果 source 非默认，则保持原行为，继续传给后端用于修改当前图。
- 新增 Puppeteer 复现脚本，记录 SSE、请求体、Source、iframe message 和截图证据。

## 为什么这么改

硬性证据显示，用户看到的 `+1253 字符` 不是目标 pg 图，而是 drawio 默认占位图。前端在新建图时把默认占位 XML 当作“当前编辑器源码”传给后端，模型返回了默认图，导致用户感知为“Completed 但没有绘图”。

## 改动文件

- `web/app/src/app/(dashboard)/draw/components/chat/AIChat.tsx`
- `docs/change/202605220013-drawio-agent-render-evidence/01-requirements.md`
- `docs/change/202605220013-drawio-agent-render-evidence/02-current-state.md`
- `docs/change/202605220013-drawio-agent-render-evidence/03-design.md`
- `docs/change/202605220013-drawio-agent-render-evidence/04-verification.md`
- `docs/change/202605220013-drawio-agent-render-evidence/05-delivery.md`
- `docs/change/202605220013-drawio-agent-render-evidence/commands.md`
- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/drawio-repro.mjs`
- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/evidence-before.json`
- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/evidence-after.json`
- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/*.png`
- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/direct-sse-before.raw`

## 配置、接口、数据变更

- 无配置变更。
- 无公共接口变更。
- 无数据库变更。

## 验收结论

- 已完成：drawio 新建图生成不再把默认占位图传给后端。
- 已完成：同一提示词“绘制pg结构图”生成后，画布渲染出 pg 结构图。
- 已完成：Source 面板内容从默认 1253 字符变为 4452 字符 pg 结构图 XML。
- 已完成：drawio iframe 收到包含 pg 结构图的 `load` 消息。

## 验证证据

- 修复前：`evidence-before.json` 记录 SSE、Source 与 iframe message 均为默认流程图。
- 修复后：`evidence-after.json` + 截图显示 pg 结构图。
- `npm run build` 通过。
- `npm run test` 存在与本任务无关的既有 graph 测试导入路径失败，已记录在 `04-verification.md`。

## 已知限制

- AI 调用耗时不稳定，本次浏览器自动化等待 `Completed + source_delta` 超过 120 秒后才采集到最终状态；最终 SSE 和截图证据完整。
- 模型可能返回 `<mxfile>` 包裹的 drawio XML，当前 drawio iframe 可正常加载，本次不额外规范化。

## 上线建议

可发布。建议后续单独清理 graph 测试导入路径债务，避免影响全量测试可信度。
