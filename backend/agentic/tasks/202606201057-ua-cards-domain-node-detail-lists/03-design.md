# 03 方案设计

**task:** `202606201057-ua-cards-domain-node-detail-lists`

## 现状问题（grounding）

`lib/cardsDomainInfo.ts` 的 `domainMetadataRows`（原 127–131 行）将 `entities` / `businessRules` / `crossDomainInteractions` / `tags` 用 `stringArrayMeta(...).join(locale.common.listSeparator)` 合并成单串塞进 `<dl>` 单行渲染，丢失了分项结构。`flowSteps` 仅在 `metrics` 里计数，面板无逐步渲染和 reveal 跳转。

## 方案（唯一，无备选）

### 数据层（`cardsDomainInfo.ts`）

1. 新增导出类型 `CardsDomainFlowStep`：
   ```ts
   { order, label, sourcePath, lineRange, revealNodeId }
   ```
2. `CardsDomainInfo` 新增五个字段：
   - `entityList: string[]`
   - `businessRuleList: string[]`
   - `crossDomainList: string[]`
   - `entryPointMeta: string`
   - `flowSteps: CardsDomainFlowStep[]`
3. `domainMetadataRows` 移除三个数组字段，保留标量（type / domainId / flowId / entryPoint / entryType / tags）
4. 新增私有函数 `domainFlowSteps(node, graph)`：按 `flow_step` 边过滤 + 以 `node.data.order` 排序 + 解析 sourcePath（`normalizeSourcePath`）和 lineRange

### 渲染层（`CardsDomainInfoPanel.tsx`）

- domain 型：在摘要下方插入 `ua-cards-domain-detail-lists` 区块：
  - `ua-cards-domain-entity-list`：`domainEntityChips` 样式 flex-wrap chips
  - `ua-cards-domain-business-rules`：`domainDetailList` `<ul>`，每项带 `–` 前缀
  - `ua-cards-domain-cross-domain`：`domainDetailList` `<ul>`
- flow 型：`ua-cards-domain-flow-detail` 区块：
  - `ua-cards-domain-entry-point`：`domainEntryPoint` mono + accent 颜色
  - `ua-cards-domain-flow-steps`：`DomainFlowStepList` 有序卡片，`data-testid=ua-cards-domain-flow-step-{revealNodeId}`

### CSS（`cards.module.css`，`.sectionTitle` 之后追加）

新增类名（共 11 个）：
`domainEntityChips` / `domainEntityChip` / `domainDetailList` / `domainDetailListItem` / `domainDetailListBullet` / `domainEntryPoint` / `domainFlowStepList` / `domainFlowStepCard` / `domainFlowStepOrder` / `domainFlowStepBody` / `domainFlowStepLabel` / `domainFlowStepMeta`

### 测试（`ua-cards-domain-info-panel.test.tsx`）

- 更新原有断言：`ua-cards-domain-metadata` → `ua-cards-domain-detail-lists`
- 新增 6 个测试用例：chips 不含 listSeparator、businessRules 独立 li、crossDomain 独立 li、flow entryPoint 显示 + step 卡片 onReveal、step 按钮 disabled 无 onReveal、`buildCardsDomainInfo` 新字段断言

## 变更范围

| 文件 | 类型 |
|---|---|
| `lib/cardsDomainInfo.ts` | 数据层，纯加性（新增字段 + 新增函数） |
| `components/panels/CardsDomainInfoPanel.tsx` | 渲染层，加性（新增区块）+ 修正原测试 testId 引用 |
| `cards.module.css` | 样式层，追加 |
| `__tests__/codesets/ua-cards-domain-info-panel.test.tsx` | 测试，更新 + 新增 |

不涉及：后端、路由、布局、其他 panel、diffOverlay、search。
