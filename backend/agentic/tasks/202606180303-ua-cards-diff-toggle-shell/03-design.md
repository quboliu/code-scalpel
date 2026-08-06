# 03 方案设计

## 候选方案

### 方案 A：直接移除差异按钮

可以避免假功能，但不利于 UA 对标，也隐藏了后续功能入口。

### 方案 B：新增 disabled DiffToggle 壳

保留入口，明确 no-data 状态；后续接入数据源时只需传入 changed/affected 集合。符合 UA 当前实现。

### 方案 C：前端临时从现有关系中推断 diff

会制造假数据，误导用户，不采用。

## 最终方案

采用方案 B。

## 组件设计

新增 `CardsDiffToggle`：

- props:
  - `locale`
  - `diffMode`
  - `changedCount`
  - `affectedCount`
  - `onToggle`
- `hasDiff = changedCount > 0`
- 无 diff 时 disabled，title 显示 no-data 文案。
- 有 diff 时可切换，开启后显示 changed / affected 计数。

新增 `useCardsDiffOverlay`：

- 当前返回空状态：`changedNodeIds = empty Set`、`affectedNodeIds = empty Set`、`diffMode`、`toggleDiffMode`。
- 若无 diff，`toggleDiffMode` 不改变状态。
- 后续真实数据源接入时替换 hook 内部实现即可。

## 变更点

- `CardsHeader.tsx` 用 `CardsDiffToggle` 替代旧“差异”按钮。
- `CardsGraphView.tsx` 接入 `useCardsDiffOverlay` 并传给 Header。
- `locales.ts` 增加 `diffToggle` 文案。
- `cards.module.css` 增加 DiffToggle 样式。

## 回滚

回滚本任务 commit 即可。

## 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend build/up
- Puppeteer：
  - 选中一个节点。
  - 点击 disabled diff button，确认 selection 仍在。
  - 确认 button disabled/no-data title。
  - Map 回归正常，console error 为 0。
