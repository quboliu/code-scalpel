# 03 方案设计

## 文档信息

- Task ID: 202605300323-workbench-doc-ui-mvp
- 需求标题: Workbench Doc 创作模式 UI MVP
- 日期: 2026-05-30
- 负责人: Codex

## 1. 设计目标

- 让 `/workbench/doc` 第一屏就是创作工作台。
- 默认 live 模式：编辑与预览同时存在，不以静态说明代替功能。
- 让用户能完成从目标到 proposal apply 的闭环。
- 明确展示 plan/proposal/revision 状态，并在页面刷新后从持久化记录恢复过程状态。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 复用 Doc Collections 详情页 | 快 | 会混淆资产管理和创作模式 | 否 |
| B | 新建三栏 Workbench Doc 单页 | 符合产品语义，可扩展 trace | 代码量较多 | 是 |
| C | 先做只读 API demo | 风险低 | 不能验证核心交互 | 否 |

## 3. 最终方案

### 3.1 布局

```text
顶部工具条：草稿选择 / 新建 / 保存状态 / 模式状态

左栏：透明状态
  - trace/evidence placeholder
  - pending/applied proposals
  - revision timeline

中栏：Live 创作区
  - 标题
  - MarkdownSourceEditor
  - MarkdownView live preview

右栏：创作控制
  - 创作目标 prompt
  - 操作意图 segmented buttons
  - 输出语言
  - 模板选择
  - 创建 plan / 确认 / 生成
```

### 3.2 行为

- 页面加载时并行拉取 documents、templates。
- 没有文档时展示内联 empty state 和“新建草稿”按钮。
- 新建草稿后自动选中。
- markdown 编辑由 `MarkdownSourceEditor` debounce 保存到 `/doc-creation/documents/:id`。
- 提交目标后创建 plan；生成 proposal 后刷新 proposals。
- 默认保持 live preview；只有用户显式预览 proposal 或刚生成 proposal 时，proposal preview 才覆盖 live preview。
- 用户继续编辑 markdown 时退出 proposal preview，避免旧 proposal 锁住 live 预览。
- apply 后刷新 document/revisions/proposals，并用 proposal/revision 恢复左侧过程状态。
- reject 后刷新 proposals。

### 3.3 状态模型

- `selectedDocumentId`
- `titleDraft`
- `liveMarkdown`
- `goal`
- `operationIntent`
- `outputLanguage`
- `selectedTemplateVersionId`
- `activePlan`
- `previewProposalId`
- `saveStatus`

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 重写 `workbench/doc/page.tsx` | 从 placeholder 到创作工作台 |
| 代码 | 复用 markdown editor/view | 不新增编辑器依赖 |
| 文档 | 新增任务五件套 | 记录本轮 UI 迭代 |

## 5. 接口 / 数据结构 / 配置变更

- 不新增后端接口。
- 如发现 `api.ts` 类型缺口，只做前端类型补齐。
- 无配置变更。

## 6. 兼容性影响

- 不影响 `/doc-collections`。
- 不影响 `/workbench/draw`、`/workbench/code`。
- 页面只消费新增 `/doc-creation` API，旧用户未进入此页不受影响。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 页面状态复杂 | 交互错乱 | 保持单页本地状态，关键动作后 invalidate query | Console error |
| autosave 误覆盖 | 文档内容错乱 | 只保存当前 selected document，切换文档时重置 live state | PATCH 错误 |
| proposal apply 冲突 | 接受失败 | 后端 409 已处理，前端 toast 并刷新 | proposal status |

## 8. 回滚方案

1. 回退本次 commit。
2. `/workbench/doc` 回到占位页；后端地基保留。
3. 用户已创建的草稿仍可通过 `/doc-creation` API 或后续 UI 读取。

## 9. 验证方案

- 窄范围 TypeScript 检查覆盖 `workbench/doc/page.tsx`、`api.ts`、复用组件依赖。
- 如可行，运行 `npm test` 或指定 vitest；若受既有问题阻塞，记录原因。
- `git diff --check`。
- 手动静态检查交互路径和 UI 状态。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 单页 UI MVP，不接真实 agent。
- 需补充事项: 后续任务再做真实 trace、联网搜索、Space 发布、Draw 联动。
