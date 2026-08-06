# 03 方案设计

## 文档信息

- Task ID: 202606181606-ua-cards-chat-context
- 需求标题: Cards 搜索补齐 UA Chat context 复制
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 对标 UA `context-builder` 的查询上下文能力。
- 复用 Cards 现有搜索排序和关系模型。
- UI 改动小而明确，不影响搜索输入和结果选择。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 新建独立 SearchEngine | 接近 UA 原始实现 | 会产生第二套搜索口径 | 否 |
| B | 复用 `buildSearchResults` 并增加 limit 参数 | 搜索口径统一，改动可控 | 需要扩展函数签名 | 是 |
| C | 只复制当前下拉 5 条结果 | 最小改动 | 上下文不足，无法对标 UA 一跳扩展 | 否 |

## 3. 最终方案

- 新增 `cardsChatContext.ts`：
  - 调用 `buildSearchResults(model, query, locale, mode, limit)` 获取直接命中。
  - 将直接命中扩展一跳关系，补齐相关文件、包、层。
  - 格式化 Markdown prompt。
- `buildSearchResults` 增加可选 `limit` 参数，默认仍为 5，保持 UI 行为不变。
- `CardsSearchBar` 在 query 非空时显示复制上下文按钮，点击调用 `onCopyContext`，显示 copied/failed 状态。
- `CardsGraphView` 组合 `buildCardsChatContextPrompt` 与 `copyTextToClipboard`。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Chat context 纯函数 | AFK | — | US-1, US-2 | Vitest |
| S-2 | SearchBar 复制入口 | AFK | S-1 | US-1, US-3 | 组件/浏览器验证 |
| S-3 | 部署验证 | AFK | S-1, S-2 | 全部 | build + frontend-verify |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 查询上下文生成函数 | 新增纯函数 |
| 代码 | 搜索结果 limit 参数 | 默认值保持 5 |
| UI | SearchBar 复制按钮 | 仅 query 非空时显示 |
| 国际化 | Chat context 文案 | 中英文 |
| 测试 | 新增 Chat context 测试 | 覆盖一跳扩展和格式化 |

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无。
- 数据结构变更: 无持久化变更。
- 配置变更: 无。

## 7. 兼容性影响

- `buildSearchResults` 默认 limit 不变，现有 UI 和测试应保持一致。
- SearchBar 增加可选 prop，不影响其他调用点。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 剪贴板 API 失败 | 用户无法复制 | 复用已有 fallback 并显示失败态 | 浏览器验证 |
| 文案遗漏 | 构建失败或 UI 空白 | 中英文同时补齐 | TypeScript |
| 关系扩展过多 | prompt 冗长 | 限制直接命中与关系数量 | 单测 |

## 9. 回滚方案

回滚本任务提交并重新部署前端。影响仅为移除搜索上下文复制能力。

## 10. 验证方案

- `npm run test -- ua-cards-chat-context.test.ts ua-cards-search-mode.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- `scripts/deploy-frontend-cached.sh`
- 真实浏览器搜索关键词并点击复制上下文按钮，确认 copied 状态和 console error 0。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 前端 Cards 搜索与 prompt 生成。
- 需补充事项: 无。
