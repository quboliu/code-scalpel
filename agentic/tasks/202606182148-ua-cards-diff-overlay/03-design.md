# 方案设计

## 候选方案

### 方案一：等待后端提供 diff-overlay.json

优点：最接近 UA 原生 dashboard 的数据流。

缺点：会阻塞前端对标；当前后端还没有对应产物和接口。

### 方案二：前端先实现等价 diff 计算

优点：能快速形成完整用户体验；后续后端接入时只需要替换输入来源。

缺点：需要在前端维护一份 diff 映射逻辑。

### 结论

采用方案二。本轮实现前端纯函数与 hook，输入先支持 URL / localStorage。后续后端产物可复用同一套 `buildCardsDiffOverlay()` 结果结构。

## 核心算法

新增 `cardsDiffOverlay.ts`：

1. 解析变更文件输入：
   - query 参数：`diffFiles`、`changedFiles`
   - localStorage：`code-scalpel-cards-diff-files`
   - 支持逗号、换行、分号分隔
2. 路径标准化：
   - 复用 `normalizeSourcePath`
   - 去掉前导 `/`
   - 支持精确匹配和后缀匹配，兼容 repo 前缀
3. changed 节点：
   - 命中的 file 节点
   - 文件内 symbol 节点
   - 文件所属 package 节点
   - package 所属 layer 节点
4. affected 节点：
   - 遍历 `model.relations`
   - 若关系任一端 symbol 属于 changed，则该关系为 impacted
   - 另一端 symbol / projected node / file / package / layer 标为 affected
   - changed 优先级高于 affected
5. 图上表现：
   - changed：红色 ring
   - affected：琥珀色 ring
   - diffMode 开启后，非 changed / affected 节点沿用 dimmed 弱化

## 变更点

- 新增 `lib/cardsDiffOverlay.ts`
- 更新 `useCardsDiffOverlay(model)`
- 更新 `CardsGraphView` 将 diff 标记合并进节点 data
- 更新 `CardsNodeData` 类型
- 更新 `CardsNodes` 加入 diff class
- 更新 CSS 增加 diff 节点样式
- 新增单测 `ua-cards-diff-overlay.test.ts`

## 兼容性

- 无 diff 输入时保持当前按钮禁用行为。
- query / localStorage 均为空时不影响默认视图。
- 现有搜索、选中、路径查找、tour 标记仍保留；diff 只额外加入 changed / affected 和 dimmed。

## 回滚

如出现异常，可回滚本任务 commit。由于没有后端 schema / 数据库变更，回滚风险低。

## 验证方案

- `npm run test -- ua-cards-diff-overlay.test.ts`
- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
- `scripts/deploy-frontend-cached.sh`
- 真实浏览器访问：
  - `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards&diffFiles=pkg/rag/context.go`
  - 验证 Diff 按钮可用、图例显示、changed / affected 节点存在。
