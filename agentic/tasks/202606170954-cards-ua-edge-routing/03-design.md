# 03 方案设计

## 文档信息

- Task ID: 202606170954-cards-ua-edge-routing
- 需求标题: Cards 视图关系线改造成 Understand Anything 风格
- 日期: 2026-06-17
- 负责人: Codex

## 1. 最终方案

在 `cardsMapLibre.ts` 内升级 edge routing：

1. 卡片边缘锚点
   - 根据源/目标文件中心方向，选择卡片四边中面向对方的一侧。
   - 起点/终点放到边缘外侧若干像素，而不是卡片中心。

2. 选中态共享主干
   - 当 `selectedFileId` 参与该边时，以选中文件为 root。
   - 先对选中文件所有一跳目标按关系数做加权中心，确定唯一出口方向。
   - 所有一跳边从 root 同一个边缘锚点流向同一个 bundle hub，再分流到目标卡片。
   - 单条边仍保留稳定 hash 产生的轻微分支弯曲，避免分叉完全重叠。

3. 柔和路径
   - 使用三次贝塞尔采样生成 13 个 LineString 点。
   - 普通边保持低透明；selected edge 使用 halo + core 两层。

4. Layer 风格
   - 新增 `cards-file-edge-selected-halo`，位于 selected core 下方。
   - halo 宽、透明、带 `line-blur`。
   - core 更细、更清晰，颜色沿用 selected 青色。
   - `cards-file-edge` 基础背景边 layer 保留但 `visibility: none`，只显示点击选中后的一跳路径。

## 2. 变更点

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| Adapter | file edge path routing | `fileCenter` 改为 edge anchor / selected shared trunk |
| Layer | selected halo layer | 增加柔和外发光线层 |
| Layer | background edge hidden | 保留基础边数据但默认不渲染背景线 |
| 测试 | edge geometry assertions | 断言 LineString 不是两点中心直连、多条选中边共享主干、layer 包含 halo/core |
| 验证 | 真实 3002 | 点击文件后一跳边可见且不铺满背景 |

## 3. 风险与应对

| 风险 | 应对 |
| --- | --- |
| hub 位置导致线条绕远 | 使用稳定但保守的偏移，保持线条短而柔和 |
| selected edge 仍压住卡片 | 起终点使用卡片外侧锚点，layer 放在 file fill 下方 |
| 线条过亮 | halo 低透明，core 细线；基础边保持深层级弱显示 |

## 4. 验证方案

- `npm run test -- cards-model`
- `npx tsc --noEmit --pretty false`
- 3002 `frontend-verify`：
  - `file-edge` feature 存在。
  - 普通 `cards-file-edge` 渲染为 0。
  - 点击有关系文件后 `cards-file-edge-selected > 0`。
  - `cards-file-edge-selected-halo > 0`。
  - `CONSOLE_ERRORS: 0`。
