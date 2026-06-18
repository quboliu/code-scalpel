# 03 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 放进 Header | 与 UA 顶部位置相近 | Header 已拥挤，容易挤坏工具栏 | 不采用 |
| B | 放到右侧 Sidebar | 不遮挡画布 | 不是全局扫视入口，和项目概览重复 | 不采用 |
| C | 放到画布顶部 breadcrumb 同一水平带 | 不挤 header，靠近图谱语义，不压第一排节点 | 需要控制可见条目数量 | 采用 |

## 最终方案

- 新增 `CardsLayerLegend.tsx`。
- 在 `CardsGraphCanvas` 中渲染于 breadcrumb 右侧同一水平带。
- props：
  - `layers`
  - `activeLayer`
  - `locale`
- 显示：
  - 总览：`N 层`
  - 详情：当前 layer title
  - layer item：色点、名称、文件数
- 为避免图例变成第二个侧栏，最多展示 3 个 layer item：
  - 总览展示前三个 layer。
  - 详情中 active layer 固定排第一，其后展示两个上下文 layer。
  - 其他 layer 用 `+N 层` / `+N more` 收纳。
- active layer：
  - 当前 layer 高亮。
  - 非 active layer 降低透明度。
- CSS：
  - 受限宽度的 pill 浮层。
  - 与 breadcrumb 同行，避开第一排节点。
  - dark/light 主题可读。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-layer-legend ua-cards-model geojson-api`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 3000
- Puppeteer 验证 legend 出现、剩余计数可见、进入 layer 后 active 状态存在、legend 与可见节点重叠数为 0、console error 为 0。
