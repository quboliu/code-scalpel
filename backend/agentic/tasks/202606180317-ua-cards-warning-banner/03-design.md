# 03 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只做一个静态 WarningBanner 壳 | 快 | 没有真实数据，容易误导 | 不采用 |
| B | 在 `CardsGraphView` 里临时扫描 model 并展示 | 改动小 | 诊断逻辑散在 UI，后续难维护 | 不采用 |
| C | 在 model 构建阶段产出 `issues`，UI 只展示 | 可追溯、干净、可测试 | 需要改模型类型和测试 | 采用 |

## 最终方案

新增 Cards 专用 issue 类型：

```ts
export type CardsGraphIssueLevel = 'fatal' | 'dropped' | 'auto-corrected'
export type CardsGraphIssue = {
    level: CardsGraphIssueLevel
    category: string
    message: string
}
```

在 `CardsGraphModel` 增加 `issues: CardsGraphIssue[]`。

模型构建阶段记录：

- `dropped`: `relEdge` 端点缺失，或关系无法投影到 Cards 节点。
- `auto-corrected`: 只有符号没有 building 时，为文件补默认 package 的情况。
- `fatal`: overview ELK 布局失败并回退 fallback。

为避免横幅过度刷屏：

- issue 按 `level|category|message` 去重。
- 列表最多保留可读数量，摘要显示真实数量。

新增 `CardsWarningBanner.tsx`：

- 只接收 `issues` 与 `locale`。
- 无 issue 时返回 `null`。
- 默认收起，点击展开。
- 按 `fatal`、`dropped`、`auto-corrected` 分组。
- 提供复制按钮；Clipboard 不可用时只显示失败状态，不抛页面错误。

接入位置：

- `CardsGraphView` 中放在 `CardsSearchBar` 下方、`main` 上方，与 UA 原始布局一致。

## 实施切片

| 切片 | 内容 | 验证 |
| --- | --- | --- |
| S-1 | 类型与模型 issues | 单测 |
| S-2 | WarningBanner UI + locale + CSS | 构建 + 浏览器 |
| S-3 | 3000 部署与症状级验证 | Puppeteer |

## 兼容性

- `buildUaCardsModel` 的返回对象新增字段，不破坏现有调用。
- 原有无 issue 图谱页面不显示新 UI。
- 不改变任何节点/边布局和点击逻辑。

## 回滚

回滚本任务提交并重新部署 frontend。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-model geojson-api`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend 重建并部署到 3000
- `frontend-verify` 打真实 Cards 页面：
  - 页面可加载。
  - 正常数据下横幅不出现或仅在真实 issue 存在时显示。
  - 如果横幅存在，可展开。
  - console error 为 0。
