# 需求分析

## 文档信息

- Task ID: 202604021500-agent-p0-critical-fixes
- 任务级别: A 级（多文件重构）
- 日期: 2026-04-02

## 需求背景

基于 `docs/insights/agent-gap-analysis-vs-claude-code.md` 和 `docs/insights/agent-p0-critical-fixes-design.md` 的分析，当前 Agent 系统存在三项致命差距。

## 目标

1. **P0-1**: Native loop 集成上下文窗口自动管理（auto-compact）
2. **P0-2**: 流式 LLM 调用接口（Streaming）— 本次先定义接口和框架，实际 provider 适配后续完成
3. **P0-3**: Tool result 分层限制与持久化

## 验收标准

1. Native loop 在 messages 膨胀到阈值时自动触发压缩，不会无限增长
2. `StreamingChatCompletionProvider` 接口定义完成，loop 中有降级逻辑
3. 工具结果超过阈值时持久化到磁盘而非硬截断
4. 所有改动向后兼容，不破坏现有 Planner 模式
5. 编译通过，现有测试通过

## 设计文档

详细设计见 `docs/insights/agent-p0-critical-fixes-design.md`
