# 04 部署与验证

## 文档信息

- Task ID: 202606120316-m7-l1-viewport-fit
- 需求标题: 修复 M7 图谱 L1 预计算布局视图视觉适配缺陷
- 日期: 2026-06-12
- 负责人: Codex
- 部署环境: 本地前端构建验证；不部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | 通过 | 零错误；最终补丁后重跑通过 |
| 构建 | `npm run build` | 通过 | 构建成功；存在仓库既有 lint warning，未阻断 |

## 2. 单元测试

未计划新增单元测试。本次缺陷主要为 React Flow 视口与视觉尺度适配，现有代码缺少稳定 DOM/viewport 单测切口；以 TypeScript、生产构建和报告作为最小验证。

## 3. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| L1 预计算首屏 | 289 社区可读全景，节点不再近乎空白 | 代码实现了社区坐标归一、节点 log 面积分级、L1 专用 fit 参数 | 通过静态验证 |
| L1 聚合边 | `community_edges` 干线可见 | L1 边保留 log 权重，提高最小线宽和 opacity，并按 `edge_count` 降序保留上限内干线 | 通过静态验证 |
| L2/L3 切换 | 进入和返回平滑 fit 当前范围 | 代码按当前构建节点 id 调用双 RAF `fitView`，detail/overview 使用独立平滑 fit 参数 | 通过静态验证 |

## 4. 部署步骤记录

无。本任务不部署，不运行 Docker。

## 5. 验证证据

- `web/app`: `npx tsc --noEmit`，退出码 0。
- `web/app`: `npm run build`，退出码 0。
- `/tmp/m7-fit-report.md` 已生成。
- 未做 live puppeteer 截图验证：本地改动未部署到 live 栈，按 frontend-verify 约束直接打 live 不能观察本次改动。

## 6. 验证结论

满足用户指定的最小验证要求。视觉症状级验证需部署包含本次改动的前端后再对 live 页面截图/测量。
