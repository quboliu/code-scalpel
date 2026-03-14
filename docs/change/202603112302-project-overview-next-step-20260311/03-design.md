# 方案设计：202603112302-project-overview-next-step-20260311

## 候选方案对比

### 方案 A：继续追加 Studio / Generation 新功能

候选内容：

- 新增更复杂的 artifact 列表页
- 做 revision diff
- 做 branch-aware lineage
- 做更深的 queue / cancellation 改造

优点：

- 能继续快速扩展产品能力

缺点：

- 当前回归保障薄弱，继续扩功能会放大回归风险
- 主链路关键动作还没有被自动化覆盖，先加功能性价比不高

### 方案 B：优先补主链路浏览器 smoke，覆盖 artifact 详情关键动作

候选内容：

- 在现有 `npm --prefix web/app run smoke:studio` 基础上扩展断言
- 覆盖 artifact 详情页中的：
  - feedback submit
  - revision submit
  - artifact download click
  - report download click

优点：

- 直接补齐当前最薄弱的回归保护缺口
- 覆盖的是已经存在且业务价值高的动作
- 与现有 Studio 自动化基线连续，不需要新建整套测试框架
- 为后续 UI 重构、Generation 深化、CLI 封装提供保护网

缺点：

- 不直接新增用户可见功能
- 需要准备稳定可复用的验证数据或脚本前置条件

### 方案 C：优先补平台 CLI 对 Studio / Generation 能力的封装

优点：

- 能让平台能力从浏览器外也可操作
- 便于脚本化调用

缺点：

- 当前 CLI 主线本身已有未收口改动
- 若缺少稳定回归验证，CLI 封装只会叠加新的维护面

## 最终方案与选择理由

选择方案 B：**下一步优先补 Studio 浏览器 smoke，对 artifact 详情关键动作做端到端回归覆盖。**

选择理由：

1. Studio / Generation 主链路已经通过 API-first 与页面冒烟证明“可用”。
2. 项目自身缺少系统化单测，浏览器 smoke 是当前最现实、收益最高的保护层。
3. 已有文档已明确指出反馈、修订、下载动作尚未纳入 smoke，这个缺口具体、清晰、可执行。
4. 在继续做视觉优化、交互细化、CLI 封装或更深后端改造前，先补主链路回归更稳妥。

## 变更点清单

本次任务不做业务代码变更，仅定义推荐方向。推荐的下一任务应包括：

- 扩展 `scripts/studio-browser-smoke.mjs`
- 增加 artifact detail 动作级断言
- 产出更多 smoke 证据文件
- 更新对应 change 文档与验证记录

## 接口 / 数据结构 / 配置变更

本次任务无接口、数据结构、配置变更。

后续推荐任务原则上应优先复用现有 API，不新增接口，除非 smoke 暴露真实缺陷。

## 兼容性影响

本次任务无兼容性影响。

后续推荐任务若只补 smoke，则对运行时无兼容性影响；若在执行中发现真实页面缺陷，需要单独按 change 任务处理。

## 回滚方案

本次仅新增文档，无运行时代码改动，删除 `docs/change/202603112302-project-overview-next-step-20260311/` 即可回滚。

## 验证方案

本次任务验证方式：

- 校验仓库主结构、入口、部署配置、关键代码路径
- 校验当前 git 工作区状态
- 校验已有闭环文档中的最近结论与遗留问题
- 交叉确认测试覆盖现状与下一步建议的一致性

## 建议执行顺序

推荐下一任务按以下顺序推进：

1. 先为“Studio 关键动作 smoke 扩展”建立独立 task-id 和文档
2. 固化测试数据准备方式
3. 扩展 smoke 覆盖 feedback / revision / download
4. 执行 `npm --prefix web/app run build` 与 `npm --prefix web/app run smoke:studio`
5. 若 smoke 暴露真实缺陷，再拆后续修复任务
