# 01 需求分析

task: 202606021800-market-reference-diagram-paradigm
级别: A（功能开发，后端+前端多文件）

## 背景

资产平台北极星（ADR 0013）定义社区交互**双轨**：
- **Fork（拷贝）**：在 fork 者名下生成新副本，断开上游联动，独立演化。**已实装**（diagram/doc/图范式 fork）。
- **Reference（借用指针）**：不拷贝，按指针使用，**跟随上游**（漂移/可升级提示）。**未实装**——本任务补齐双轨的另一半。

ADR 0013 原文：「Reference（借用指针）：不拷贝，按指针使用（doc 绑定社区某版范式、@项目 引用 public codeset 取证），跟随上游（漂移/可升级提示），跟随 published 指针。」

## 目标（v1 范围决策已锁）

经决策（2026-06-02）：
- **v1 切片 = 图 ↔ public 图范式**（Q1）：复用已实装的 DiagramSet↔图范式绑定 plumbing，放开「能借用别人的 public 图范式」。
- **跟随语义 = 钉版本 + 可升级提示**（Q2）：绑定钉在借用时那一版；上游出新默认版本时显示「可升级」，用户手动升级（复用 UpgradeDiagramParadigmBinding + CanUpgrade）。
- **悬垂兜底 = 保留最后版本快照**（Q3）：借用/升级时缓存该版本 body 快照；上游撤回（unpublish）或删除后仍能用快照生成，并提示「上游已撤回，停留在 vX」。

## 非目标

- 不做文档↔写作范式 reference（v2）。
- 不做 @项目 引用 public codeset（v3，最大工程）。
- 不做跨引擎 reference（引擎一致硬约束保持）。
- 不做双向同步、不做自动跟随最新（明确选了钉版本）。
- 不动 fork 逻辑（双轨并存，互不替代）。

## 用户故事

- 作为社区浏览者，在 `/market` 看到某用户公开的图范式，点「借用（Use）」把它绑定到我自己同引擎的某张图上——不产生副本，跟随原作者更新。
- 作为借用者，当原作者发布该图范式的新版本时，我在图详情看到「可升级」提示，可一键升级到新版（也可不升、停留在当前版）。
- 作为借用者，当原作者把该图范式撤回（设为私有）或删除后，我的图仍能用借用时的快照生成图，并被提示「上游已撤回」，不中断创作。
- 作为画图用户，借用的图范式与 fork 的图范式在 Draw 消费链路一致（图范式 body + 引擎 skill + 意图，防漂移），引擎不一致绝不注入。

## 输入输出

- 输入：Market 图范式卡片（public/system）+ 我的同引擎图集列表。
- 输出：DiagramSet.bound_diagram_template_version_id 指向被借用的（他人 public）图范式版本 + body 快照；Draw 消费时注入。

## 影响范围

- 后端：`pkg/api/diagramparadigm/`（binding_service 可见性放开 + 快照写入 + Load 兜底 + 撤回状态）、`internal/models/diagram_set.go`（快照列）+ 迁移。
- 前端：`/market` 图范式卡「借用」按钮 + 选图 Dialog；图详情绑定区「可升级 / 上游已撤回」提示；i18n。

## 约束

- **引擎一致硬约束**不可破（防漂移第一闸），借用同样校验。
- 借用 ≠ 可编辑：借用别人的 public 范式只读跟随，不能改其内容（findMutableTemplate 仍 owner-only）。
- owner 隔离：只能把范式绑到自己拥有的非 builtin 图上。
- 安全：借用私有/不可见范式 → 404（不泄漏）。

## 风险

- 中。新增 DiagramSet 列（P 级边缘——但非鉴权/支付，属功能列），需迁移；放开 binding 可见性须确保仅放开到 public（不波及 private 他人范式）；快照写入须在 set/upgrade 两路径都覆盖，否则兜底失效。

## 验收

- 借用他人 public 图范式 → 绑定成功、跟随、Draw 注入；借用私有 → 404。
- 上游升级默认版本 → CanUpgrade=true；升级后快照刷新。
- 上游 unpublish/删除 → Load 走快照兜底、提示撤回。
- 引擎不一致借用 → 400 拦截。
- go build + 单测 + tsc 全绿；live 真实端点 + puppeteer 症状级验证。
