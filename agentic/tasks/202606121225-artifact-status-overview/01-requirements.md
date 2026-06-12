# 01 需求分析

## 文档信息

- Task ID: 202606121225-artifact-status-overview
- 需求标题: 产物状态条重定义并迁至概览页
- 日期: 2026-06-12
- 负责人: Codex
- 关联需求/工单: 用户对话需求

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 已完成 Profile Card 合一：readme 文轨更名为 profile，概览页 Profile 视图渲染产物 Markdown，四轨手动重跑 API 已存在。当前产物状态条仍放在术语册页，并直接展示内部轨道。

### 1.2 触发原因

产物状态属于项目总览信息，不应绑定在术语册子页；同时 enrich 是内部加工步骤，不应作为用户可感知产物单独展示。

### 1.3 当前痛点

- 术语册页承担了项目级状态展示，信息层级不准。
- 状态格展示 enrich/lexicon/readme/diagram 等内部轨道，用户理解成本高。
- 知识图谱状态需要同时表达分析与布局进度，单看 artifact run 不足以支撑产品口径。

## 2. 目标与非目标

### 2.1 目标

- 在概览页 Overview tab 增加「产物状态」四格：知识图谱、Profile Card、术语册、架构图。
- 后端提供或复用轻量聚合接口，前端不拼多个请求。
- 知识图谱格按分析状态与布局版本一致性判定：分析成功且 layout_version == graph_version 才 success；布局落后/计算中为 generating；分析失败为 failed。
- enrich 不再单独展示，其失败信息并入知识图谱格细节。
- 每格保留手动重跑入口：知识图谱触发布局 rebuild；其余三格触发对应 artifact track rerun。
- 从术语册页移除旧项目级状态条，仅保留术语册自身状态提示和既有功能。

### 2.2 非目标

- 不改 artifact run、analysis run、layout 相关持久化结构。
- 不改变现有 profile/lexicon/diagram 生成语义。
- 不新增 Docker、部署脚本或生产配置。
- 不启动 dev server、live 栈或 compose。

## 3. 用户故事（User Stories）

1. 作为项目用户，我希望在概览页看到四个用户可理解的产物状态，以便快速判断项目是否可用。
2. 作为项目用户，我希望知识图谱状态包含布局是否完成的信息，以便避免误以为图谱已可交互但布局仍在生成。
3. 作为项目用户，我希望失败状态能说明失败原因，以便知道应该重跑哪一类产物。
4. 作为项目用户，我希望每个产物格都能手动重跑，以便不用跳转到内部页面排障。
5. 作为术语册用户，我希望术语册页聚焦术语册内容和自身状态，以便减少无关总览信息干扰。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 打开项目概览页或术语册页，点击产物格重跑按钮。
- 系统输入: analysis run、artifact run、layout community version、artifact rerun/rebuild API。
- 依赖输入: 当前用户权限与项目归属校验。

### 4.2 输出

- 页面/接口输出: `GET /projects/:id/artifacts/status` 返回四格状态；概览页渲染四格状态卡。
- 数据输出: 不新增数据库结构；重跑沿用现有队列/任务产物。
- 日志/指标输出: 本次不新增专门日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- Go 后端 artifact API/service。
- Go 后端 graph layout 查询/重建接口复用点。
- Next.js 概览页和术语册页组件。
- Web API client 类型与调用。

### 5.2 涉及接口

- 新增或复用 `GET /projects/:id/artifacts/status`。
- 复用 `POST /projects/:id/artifacts/tracks/:track/rerun`。
- 复用 `POST /projects/:id/graph/layout/rebuild`。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 读取 `analysis_runs`、`artifact_runs` 及图谱布局版本来源。
- 不迁移、不新增表字段。

### 5.5 涉及部署/运维

- 常规后端与前端发布；无额外运维动作。

## 6. 约束条件

- 技术约束: 前端不得拼多接口；状态聚合应由后端完成。
- 时间约束: 本轮完成最小闭环。
- 兼容性约束: 不破坏既有 artifact/rerun/layout API。
- 安全/权限约束: 聚合接口需沿用项目访问权限校验。
- 执行约束: 不跑 git、docker、compose、dev server、live 栈。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 分析状态与布局版本来源理解偏差 | 知识图谱状态误判 | 中 | 先勘察现有 layout communities 接口和 analysis 查询逻辑，复用同源判断 |
| 术语册旧状态条承担了局部提示 | 移除后功能丢失 | 中 | 区分项目级状态条与术语册自身状态提示，仅移除前者 |
| 前端状态枚举与后端 run 状态不一致 | UI 展示异常 | 中 | 后端统一输出产品状态，前端只做展示和按钮状态 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 概览页展示四格产品口径产物状态 | 页面出现知识图谱、Profile Card、术语册、架构图四格，无 enrich 单格 | US-1 |
| AC-2 | 知识图谱状态按分析与布局版本聚合 | 分析成功且版本一致为 success；布局落后为 generating；分析失败为 failed | US-2 |
| AC-3 | enrich 失败不单独展示 | enrich 失败信息进入知识图谱细节提示或次级文案 | US-3 |
| AC-4 | 四格可重跑 | 知识图谱调用 layout rebuild，其余三格调用对应 track rerun | US-4 |
| AC-5 | 术语册页不再展示项目级旧状态条 | `/codesets/[id]/lexicon` 移除旧四轨状态条，其他术语册功能保留 | US-5 |
| AC-6 | 门禁通过 | `go build ./...`、改动包 go test、`cd web/app && npm run build` 通过或记录阻塞 | US-1 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 现有 layout communities 返回字段、analysis latest 查询方式、旧状态条位置。
- 是否存在阻塞: 暂无。
