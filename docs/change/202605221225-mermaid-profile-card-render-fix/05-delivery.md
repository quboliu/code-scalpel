# 交付总结与闭环

## 改了什么

- `GraphRenderer` 增加 `errorMode`：
  - 默认 `details` 保留原始错误明细，供绘图、编辑、调试类场景使用。
  - `summary` 模式只显示 `Diagram preview unavailable.`，避免阅读页暴露 Mermaid parser 原始错误。
- Mermaid 渲染前先执行 `mermaid.parse(source)`，避免非法 Mermaid 进入 `render` 并生成 Mermaid 自带错误 SVG。
- 对 `render` 返回的 SVG 增加兜底检测，如果包含 Mermaid 错误特征文本，也转为受控错误。
- `MarkdownView` 在阅读态图表渲染时使用 `errorMode="summary"`。
- 增加 GraphRenderer 组件测试，覆盖 summary 模式不显示 `Syntax error in text`，以及默认 details 模式仍保留错误明细。

## 为什么这么改

用户看到的是页面底部的 Mermaid 错误图，不是服务端 HTML 或接口错误。根因在前端 Markdown 渲染边界：LLM 或历史内容中只要出现非法 Mermaid fenced block，旧实现就可能把 Mermaid 自带错误 SVG 当正文注入页面。

修复放在 `GraphRenderer/MarkdownView`，可以覆盖 Profile Card、Space Markdown、Agent 报告、文档集合等复用阅读场景，同时不破坏合法 Mermaid 图表渲染。

## 改动文件

- `web/app/src/components/graph-renderer/index.tsx`
- `web/app/src/components/doc-collection/MarkdownView.tsx`
- `web/app/src/__tests__/components/graph-renderer.test.tsx`
- `docs/change/202605221225-mermaid-profile-card-render-fix/*`

## 配置、接口、数据变更

- 无后端接口变更。
- 无数据库变更。
- 无部署配置变更。
- 仅新增前端组件内部 prop：`errorMode?: 'details' | 'summary'`。

## 验收闭环

| 验收项 | 结果 |
| --- | --- |
| 确认用户报告现象 | ✅ 已通过用户截图确认 |
| 排查触发链路 | ✅ 已定位到 Profile Card Markdown 的 Mermaid fence 经 `MarkdownView -> GraphRenderer -> mermaid.render` 渲染 |
| 阻止 Mermaid 原始错误出现在阅读页 | ✅ 已实现 summary 降级 |
| 保留调试场景错误明细 | ✅ 默认 `details` 模式保持错误明细 |
| 组件回归测试 | ✅ `npm run test -- --run src/__tests__/components/graph-renderer.test.tsx` 通过 |
| 前端构建 | ✅ `npm run build` 通过 |
| 部署 | ✅ Docker 前端已重建并启动 |
| 症状级验证 | ✅ 真实目标页和非法 Mermaid 注入场景均不再显示原始 Mermaid 错误 |

## 已知限制

- 非法 Mermaid 在阅读态会降级为简洁提示，不会自动修正图表源码。
- 如果用户浏览器持有旧前端静态资源，需要刷新页面或清缓存后看到修复。

## 上线建议

可发布。该改动只影响前端渲染错误展示方式，不涉及后端、数据库或权限逻辑。

## 后续待办

- 可在后续任务中考虑给 Profile Card 生成提示词增加 Mermaid 语法约束，降低非法图表出现概率，但这不是本次页面报错的必要修复条件。
