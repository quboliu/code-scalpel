# 方案设计

## 候选方案

### 方案一：前端纯函数生成 explain prompt

新增 `cardsExplainContext.ts`：

- 输入 `model`、`selection`、`locale`。
- 统一生成 `CardsExplainContext`。
- 输出 Markdown prompt。
- InfoPanel 按钮调用 clipboard。

优点：

- 不新增后端接口。
- 可单元测试。
- 与当前 Cards 选择模型天然一致。

缺点：

- 只使用当前前端已加载模型，不包含后端懒生成的 AI 摘要。

### 方案二：后端生成 explain prompt

新增 API，由后端按 codeset / nodeId 生成上下文。

优点：

- 可复用后端完整图谱数据。
- 后续可扩展持久化与 LLM 生成。

缺点：

- 改动面大。
- 与当前 Cards 快速对标目标不匹配。
- 需要接口、鉴权、测试和部署链路。

## 最终方案

采用方案一。先把 UA 原生 explain-builder 的交互能力接入前端：选中节点后一键复制 Deep Dive prompt。后续如果要“首次点击生成并存储 AI 解释”，再在这个 prompt 基础上接后端懒加载。

## 实施切片

1. 新增 prompt 生成纯函数。
2. 新增 clipboard helper。
3. 在 `NodeIdentityCard` 加复制解释上下文按钮。
4. 补中英文 locale。
5. 补 Vitest。
6. 构建、部署、真实浏览器冒烟。

## 数据结构

新增：

- `CardsExplainContext`
  - `projectTitle`
  - `target`
  - `children`
  - `connected`
  - `relations`
  - `metrics`

不改后端接口，不改已有 `CardsGraphModel`。

## 兼容性

- 原有 InfoPanel 展示不删除。
- Focus 按钮保留。
- 复制按钮只新增行为，不影响选择、路径、筛选、导出。

## 回滚

删除新增 helper、按钮和 locale 文案即可恢复。

## 验证方案

- 单元测试：
  - package prompt 包含 cohesion、files、symbols。
  - file prompt 包含源码路径、defined symbols。
  - symbol prompt 包含 incoming/outgoing relation。
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000。
- Puppeteer 点击节点并点击复制按钮，确认按钮反馈和 console error 为 0。
