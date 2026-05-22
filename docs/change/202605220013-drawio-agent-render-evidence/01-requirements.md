# 需求分析

## 文档信息

- Task ID: 202605220013-drawio-agent-render-evidence
- 日期: 2026-05-22
- 任务级别: A 级

## 需求背景

用户在 `/draw` 模块选择 drawio 引擎并输入“绘制 pg 结构图”后，AI 对话显示 `Completed`、事件里出现“正在以 drawio 引擎生成…”和 `+1253 字符`，但 drawio 画布没有实际绘图。用户明确要求必须拿到日志、SSE、浏览器状态等硬性证据，禁止靠推断盲猜。

## 目标

- 复现 drawio 引擎 AI 生成完成但画布不更新的症状。
- 抓取一手证据：浏览器 Console、`/draw-agent/chat` SSE 原文、Source 面板实际内容、drawio iframe 消息和截图。
- 基于证据定位断点，并修复使 drawio AI 生成结果能稳定写入 Source 和画布。
- 在现有审阅端口上复用验证，不新增或停止无关服务。

## 非目标

- 不改动 3000、3002、3004 等其他任务正在使用的服务。
- 不重构 draw 模块整体架构。
- 不调整后端 LLM 提示词质量，除非证据证明接口事件协议有缺陷。

## 输入输出

- 输入：用户提示词“绘制 pg 结构图”、drawio 引擎、当前 `/draw` 前端页面和后端 `/draw-agent/chat` SSE。
- 输出：可渲染的 drawio XML 被写入 Source，并加载到 drawio iframe 画布。

## 影响范围

- 前端 draw AI 对话流处理。
- drawio 画布的 source 应用时序。
- 本次排查相关文档与复现脚本。

## 约束条件

- 必须先拿症状层证据，再改代码。
- 不启动新服务，不停止任何非本任务明确允许停止的服务。
- 复用当前 3005 审阅端口进行验证。
- 文档使用新加坡中文。

## 风险点

- drawio iframe 来自 diagrams.net，存在跨域限制，只能通过父页面可见消息、Source 内容和截图间接验证画布加载。
- SSE 是流式响应，浏览器自动化读取响应体可能需要额外 fetch 包装或 DevTools 侧监听。
- 如果后端 LLM 返回非 drawio XML，需要区分“生成内容无效”和“有效内容未应用”两个问题。

## 验收标准

- 复现前有证据文件记录原始 SSE、UI 状态、Source 内容和截图。
- 修复后同一提示词在 drawio 引擎下出现 `source.final` 或等价最终 source 应用证据。
- 修复后 Source 面板包含新生成的 `<mxGraphModel>` 内容，长度与 SSE 生成内容一致或可解释。
- 修复后 drawio iframe 完成加载，截图可见非默认的 pg 结构图内容。
- 构建或相关测试通过；若某项无法执行，需记录原因和替代验证。
