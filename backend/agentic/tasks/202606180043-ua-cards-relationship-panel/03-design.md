# 03 方案设计

## 文档信息

- Task ID: 202606180043-ua-cards-relationship-panel
- 需求标题: Cards 选中详情加入一跳关系说明
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 为所有选中节点提供统一一跳关系说明。
- 每条关系包含 direction、relType、related node、path explanation。
- 保持当前 model 为单一事实源。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只增强 symbol incoming/outgoing | 改动少 | file/package/layer 仍缺关系说明 | 否 |
| B | 从 model slices 收集一跳边并展示 | 覆盖所有节点，复用现有事实源 | 需要去重和解释文案 | 是 |
| C | 新增后端 Relationship API | 语义更强 | 本轮范围过大，可能引入第二套边 | 否 |

## 3. 最终方案

- 新增 `CardsRelationshipPanel`。
- 从 `model.overviewEdges`、`packageOverviewByLayer`、`detailByPackage` 收集包含当前 `selection.nodeId` 的边。
- 使用 `model.nodeToSelection` 将另一端节点转换为可读 label。
- 对每条边生成说明：`source label -> target label · relType`。
- symbol 详情保留 incoming/outgoing 关系列表，同时在上方展示统一关系面板。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增关系行派生和展示 | AFK | — | 1,2 | TypeScript 构建 |
| S-2 | 接入 InfoPanel | AFK | S-1 | 1,3 | 浏览器点击验证 |
| S-3 | 部署与验证 | AFK | S-2 | 1 | 3000 live 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `CardsRelationshipPanel` | 统一一跳关系说明 |
| 代码 | `CardsSelectionInfoPanel` | 在各 selection 详情中挂入关系面板 |
| 接口 | 无 | 不改后端接口 |
| 配置 | 无 | 不改配置 |
| 部署 | frontend | 重建并部署 3000 |

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无。
- 数据结构变更: 无持久化变更。
- 配置变更: 无。

## 7. 兼容性影响

- 向后兼容。
- 只增加详情展示，不影响底图计算。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 重复边过多 | 详情面板噪音 | edge id 去重，最多展示 12 条 | 浏览器截图 |
| 相关节点 label 缺失 | 用户看不懂 | fallback 到 node id/sourceEntity | DOM 文本 |
| 点击相关节点失败 | 交互断裂 | 真实浏览器点击关系行 | console error |

## 9. 回滚方案

1. 回滚本任务提交。
2. 重新构建 frontend。
3. 重启 3000 frontend 容器。

## 10. 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend 构建与重启
- Puppeteer 真实页面验证关系面板、关系行点击、Map 切换

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Cards 详情面板的一跳关系说明。
- 需补充事项: 无。
