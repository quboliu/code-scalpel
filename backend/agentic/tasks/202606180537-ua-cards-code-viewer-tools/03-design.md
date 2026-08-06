# 03 方案设计

## 候选方案

### 方案 A：直接引入 Prism/Monaco

优点是更接近 UA 的语法高亮。缺点是本切片目标是补交互工具栏，引入新的渲染器会扩大风险，并可能影响 dock 滚动性能。

### 方案 B：保留现有轻量行渲染，增加工具栏与纯函数行窗口

优点是改动集中，不新增依赖；可以把“折叠窗口”和“复制当前可见源码”做成纯函数，便于测试。缺点是语法高亮仍然留到后续切片。

## 最终方案

采用方案 B。

## 设计细节

- 新增 `cardsCodeViewer.ts`，集中处理：
  - 源码拆行。
  - 根据 `highlightedRange` 计算完整模式或聚焦模式下的可见行段。
  - 生成折叠提示段。
  - 从可见行段生成复制文本。
- `CardsCodeViewer.tsx` 增加局部状态：
  - `focusedMode`：仅符号选择且有高亮范围时可用。
  - `copyState`：`idle` / `copied` / `failed`。
- 工具栏按钮：
  - 复制当前可见源码：优先 `navigator.clipboard.writeText`，失败后显示失败态。
  - 聚焦/完整文件切换：只在符号有行范围且源码加载后显示。
  - 重试：只在错误态显示，调用 `query.refetch()`。
- 错误态改成 UA 风格的边框卡片，并加入重试按钮。
- `data-testid`：
  - `ua-cards-code-viewer`
  - `ua-cards-code-copy`
  - `ua-cards-code-focus-toggle`
  - `ua-cards-code-retry`
  - `ua-cards-code-fold`

## 兼容性

- 默认仍显示完整文件，避免改变用户已有预期。
- dock/modal 结构不变。
- 文件选择没有高亮范围时不显示聚焦按钮。
- 剪贴板失败不会影响源码阅读。

## 验证方案

- 单测覆盖纯函数：
  - 完整模式返回所有行。
  - 聚焦模式正确 clamp，并生成前后折叠段。
  - 复制文本只包含可见源码行，不包含行号和折叠提示。
- 前端构建通过。
- 部署到 3000 后用真实浏览器打开 Cards 视图，点击一个可打开源码的节点，验证 CodeViewer 出现且 Console errors 为 0。

## 回滚方案

回滚本任务提交即可恢复到基础 `CardsCodeViewer`。本切片不改变后端和数据结构。
