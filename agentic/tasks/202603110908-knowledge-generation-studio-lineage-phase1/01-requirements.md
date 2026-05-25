# 202603110323-knowledge-generation-studio-lineage-phase1 需求分析

## 需求背景

当前知识生成主线已经具备 artifact feedback、revision run、workflow visibility 和 generation report，但 Studio 中 artifact 仍主要以平铺卡片展示。用户虽然能看到 `version_no` 和 `parent_artifact_id`，却仍需要手动扫描 artifact 列表，难以快速理解某个 artifact 属于哪条 revision chain，也难以在一条 lineage 内连续跳转查看上下文。

最新交接文档已明确将 `202603110323-knowledge-generation-studio-lineage-phase1` 作为下一优先阶段。

## 目标与非目标

### 目标

- 为单个 artifact 提供可直接获取的 lineage 数据视图
- 在 Studio 中展示当前 artifact 所属 revision chain
- 允许用户在 lineage 上快速切换版本，而不必依赖平铺 artifact 卡片人工判断
- 保持现有 revision、feedback、download、workflow/report 能力不回退

### 非目标

- 不实现多分支 revision merge
- 不实现 artifact diff
- 不实现 publish/release 流程
- 不修改 generation runtime、orchestrator 或 artifact 持久化语义

## 输入输出

### 输入

- 已存在的 `generation_artifacts` 数据
- 每个 artifact 上的 `version_no` 与 `parent_artifact_id`
- Studio 当前选中的 `artifact_id`

### 输出

- 后端新增一个 lineage 查询接口，返回当前 artifact 所属 lineage 的有序 artifact 列表
- Studio 展示 lineage 时间线/链路导航
- 用户可在 lineage 内快速切换到任意 revision

## 影响范围

- 后端 artifact API
- 前端 Studio 页面
- 前端 API 类型定义
- 本次变更文档与验证文档

## 约束条件

- 必须保持 additive change，不引入数据库 schema 变更
- 必须兼容当前线性 revision 假设
- 不扩大到全量 artifact 管理页重构
- 尽量复用现有 artifact / report / feedback 查询逻辑

## 风险点

- 当前 revision 模型隐含线性链路假设，若未来出现分叉 lineage，本期展示语义需要调整
- 若 lineage 查询只依赖分页 artifact 列表，可能出现链不完整，因此应提供独立后端查询
- Studio 需要避免因新增查询导致当前 artifact 面板明显卡顿

## 验收标准

1. 授权用户可通过 API 获取某个 artifact 的 lineage 数据。
2. lineage 返回结果按 revision 顺序可读，且包含 root artifact 与当前 artifact。
3. Studio 能直接展示 selected artifact 的 lineage，并标明当前所处版本。
4. 用户点击 lineage 中其他版本后，可切换到对应 artifact 并继续查看 content/report/activity。
5. 现有 artifact 列表、feedback、revision、download、report、workflow 展示不回退。
