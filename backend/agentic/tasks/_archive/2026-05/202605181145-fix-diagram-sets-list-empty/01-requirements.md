# 01 需求分析 — 修复 `/diagram-sets` 列表只显示 60/147

## 文档信息

- Task ID: 202605181145-fix-diagram-sets-list-empty
- 需求标题: 修复 `/diagram-sets` 页面只显示 60 条（实际 147 条）
- 日期: 2026-05-18
- 负责人: drawing-agent
- 关联需求/工单: 跟进 `202605181126-fix-diagram-sets-not-documents`（137 条图源 seed 后的可见性问题）

## 1. 需求背景

### 1.1 业务背景

- `diagram_sets` 表当前实测有 147 条（builtin 143 + user 4），是「图集模板库」的真实数据来源
- `/diagram-sets` 是图集模板管理页（不是 `/draw` 内 modal），用户期望在这里看见 / 编辑 / 删除全部图集

### 1.2 触发原因

- 用户访问 `http://localhost:3200/diagram-sets` 反馈「啥也看不到 / 显示不正确」
- 实地 puppeteer 复现：API 返回 `total:147 / items:60`，DOM 只渲染 60 张卡，header 显示「147 条」但用户能看的远不到 147 条

### 1.3 当前痛点

- 前端默认 `pageSize: 60`，单次请求只拿 60 条
- 页面没有分页器 / 无限滚动 / 「加载更多」按钮
- 剩余 87 条用户**完全无法访问**

## 2. 目标与非目标

### 2.1 目标

- 默认进入 `/diagram-sets` 即能看见全部 147 条图集
- 后端 `page_size` 支持到至少 500，覆盖未来 builtin 库增长空间
- 改动面最小（前端 1 行 + 后端 1 行）

### 2.2 非目标

- 本任务**不**实装分页 UI / 无限滚动 / 虚拟滚动（列入后续待办）
- 不重写 `useDiagramSets` 的 caching / debounce
- 不动 `/draw` 内 `DiagramLibrary` modal 行为
- 不动认证 / CORS / 部署脚本

## 3. 输入与输出

### 3.1 输入

- 用户输入: 直接打开 `/diagram-sets`，不带过滤
- 系统输入: PG `diagram_sets` 表当前 147 条
- 依赖输入: 后端 `/api/v1/diagrams` list 接口

### 3.2 输出

- 页面输出: header `147 条` + grid 渲染 147 张 `DiagramCard`
- 接口输出: `GET /api/v1/diagrams?page_size=200` 返回 `items.length === 147`

## 4. 影响范围

### 4.1 涉及模块

- 前端：`web/app/src/app/(dashboard)/diagram-sets/page.tsx`
- 后端：`pkg/api/diagramset/service.go`

### 4.2 涉及接口

- `GET /api/v1/diagrams` — 上限放宽，行为兼容

### 4.3 涉及配置

- 无

### 4.4 涉及数据/存储

- 无 schema 变更

### 4.5 涉及部署/运维

- 后端代码改动需重建 server 镜像并重启 `drawv3-server`

## 5. 约束条件

- 技术约束: 改动面最小（2 处单行）
- 时间约束: 与其它在跑任务零冲突
- 兼容性约束: 不破坏既有 30 默认值与 page_size 校验语义
- 安全/权限约束: 上限拉到 500 后，单次响应体仍受控（DiagramCard 是 CSS-only）

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 上限放宽后恶意客户端请求超大 page_size | 单响应体积膨胀 | 低 | 上限 500 仍可控；后续可加 token bucket |
| 单页渲染 200 张卡的性能 | 首屏延迟 | 低 | DiagramCard 无 mermaid 实时渲染；1440x900 实测流畅 |
| 用户原本依赖「只显示前 60 条」隐含语义 | 无（未实现分页一直就是全有效，前 60 只是限额） | 极低 | — |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | API 上限生效 | `curl ?page_size=200` 返回 `items.length === 147` |
| AC-2 | UI 显示全部 | puppeteer 截屏 grid 渲染 147 张卡 |
| AC-3 | UI smoke 不回归 | `node scripts/draw-v3-ui-smoke.mjs` 31/31 通过 |
| AC-4 | SaveAs smoke 不回归 | `node scripts/draw-v3-saveas-smoke.mjs` 8/8 通过 |
| AC-5 | 修前修后截屏对比 | 修前 60 张 / 修后 147 张 |

## 8. 结论

- 是否进入现状分析: 是
- 需确认事项: 无
- 是否存在阻塞: 无
