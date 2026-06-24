# 方案设计

## 候选方案对比

### 方案 A：只修 Profile Card 生成提示词

- 做法：要求 LLM 以后输出更保守的 Mermaid。
- 优点：源内容更干净。
- 缺点：不能修复旧内容、缓存内容、用户上传 Markdown，也不能防止未来 LLM 偶发非法图。
- 结论：不采用作为主方案。

### 方案 B：禁用 MarkdownView 的 Mermaid 渲染

- 做法：所有 `mermaid` fence 都按普通代码块展示。
- 优点：不会出现 Mermaid 错误。
- 缺点：破坏合法 Mermaid 图表能力，影响范围过大。
- 结论：不采用。

### 方案 C：GraphRenderer 增加 Mermaid 预校验与阅读态友好降级

- 做法：
  - Mermaid 渲染前先调用 `mermaid.parse(source)`。
  - 如果 `parse` 或 `render` 失败，GraphRenderer 不把 Mermaid 自带错误 SVG 注入页面。
  - 新增错误展示模式：默认保留详细错误；MarkdownView 阅读场景使用简洁模式，只显示“图表预览不可用”，避免页面底部出现 parser 原文。
  - 合法 Mermaid 图仍正常渲染。
- 优点：修复所有 MarkdownView 场景，保留合法图表能力，对编辑/调试场景保留详细错误。
- 缺点：需要调整 GraphRenderer API 和测试。
- 结论：采用。

## 最终方案

采用方案 C，在前端渲染边界做防护：

1. `GraphRendererProps` 增加 `errorMode?: 'details' | 'summary'`，默认 `details`。
2. Mermaid 分支执行 `await mermaid.default.parse(source)` 后再 `render`。
3. `GraphRenderer` 捕获错误后：
   - `details` 模式保持当前调试友好的错误明细；
   - `summary` 模式只显示简洁占位文案，不展示 Mermaid parser 原文和版本号。
4. `MarkdownView` 调用 `GraphRenderer` 时传入 `errorMode="summary"`。
5. 增加前端测试：
   - `GraphRenderer` 在 summary 模式下不展示原始 `Syntax error in text`。
   - 默认 details 模式仍可展示错误明细。

## 变更点清单

- 修改 `web/app/src/components/graph-renderer/index.tsx`。
- 修改 `web/app/src/components/doc-collection/MarkdownView.tsx`。
- 修改或新增 `web/app/src/__tests__/components/graph-renderer.test.tsx`。
- 完成前端测试、构建和浏览器症状级验证。

## 接口、数据结构、配置变更

- 仅新增前端组件内部 prop：`errorMode`。
- 不变更后端 API。
- 不变更数据库。
- 不变更部署配置。

## 兼容性影响

- 现有未传 `errorMode` 的调用点保持 `details`，调试型页面行为基本不变。
- `MarkdownView` 阅读态遇到非法图表时不再展示 Mermaid 原始错误图或错误原文，而是显示简洁降级状态。
- 合法 Mermaid 图表仍按原样渲染。

## 回滚方案

- 回滚本任务涉及的三个前端文件即可恢复旧行为。
- 由于不涉及后端、数据库和配置，回滚无需迁移。

## 验证方案

- 组件测试：覆盖 summary/details 错误模式。
- 构建检查：`npm run build`。
- 页面级验证：
  - 访问目标 codeset 页面，设置中文 locale。
  - 滚动 Profile Card 内层容器到底。
  - 确认不再出现 `Syntax error in text` 和 `mermaid version 11.13.0`。
  - 使用合法 Mermaid 内容确认仍能渲染图表或至少无错误降级。
