# 01 需求分析

**task:** `202606201057-ua-cards-domain-node-detail-lists`

## 背景

UA Cards parity 切片 N2：对标 UA `DomainNodeDetails` 组件，补全 Cards 域节点详情面板的结构化渲染能力。

## 目标

| 节点类型 | 需求 |
|---|---|
| domain | `entities` / `businessRules` / `crossDomainInteractions` 各自渲染为独立 `<ul>` 列表，每项一行；entities 可用 chip 样式 |
| flow | `entryPoint` 突出显示 + 有序 step 卡片列表，每张含 label / sourcePath / lineRange，且可点击调用 `onReveal` 跳转到实现节点 |
| step | 已有 sourceRows 覆盖（implementation path + lineRange），本切片无额外需求 |

## 非目标

- 不修改 domain 图谱布局、ELK 排版或节点卡片外观
- 不改动后端 API / codeset 适配层
- 不部署、不 push

## 用户故事

- 作为开发者，点开 domain 节点面板时，我希望看到实体列表（每项独立一行），而不是逗号分隔的单行字符串
- 作为开发者，点开 flow 节点面板时，我希望能看到入口点 + 有序 step 卡片，并可点击 step 跳转到实现节点
- 作为测试维护者，实体 / 业务规则 / 跨领域交互各有独立 `data-testid`，方便精确断言

## 验收标准

1. `entityList` / `businessRuleList` / `crossDomainList` 为 `string[]` 而不是 join 后的单串
2. `domainMetadataRows` 中不再出现 entities / businessRules / crossDomainInteractions 行
3. flow 节点 `flowSteps` 包含 `revealNodeId`，点击 step 卡片调用 `onReveal(revealNodeId)`
4. 所有 86 个测试文件、426 个测试全绿；`npm run build` 通过
