# 01 需求分析

## 文档信息

- Task ID: 202605300600-workbench-doc-prd-full
- 需求标题: Workbench Doc PRD 全量阶段推进（自动应用、plan JSON 编辑、版本恢复/复用）
- 日期: 2026-05-30
- 负责人: Codex

## 1. 需求背景

当前 `/workbench/doc` 已完成 MVP 主链路：三栏编辑、草稿、plan/proposal/revision 展示与保存。
但 PRD 规划中的关键能力仍未落地（自动应用、计划 JSON 可见可编辑、历史版本恢复与另存），导致工作流停留在“可看、可提案”而非“可闭环自动化”。

## 2. 目标与非目标

### 2.1 目标

- 把 `apply_mode` 从配置项落地为可控的用户操作模式：`confirm` 与 `auto`。
- 在 Workbench Doc 右侧策略区增加 `plan_json` 的可见与可编辑入口，支持结构化计划校验与保存。
- 实现历史版本恢复能力：
  - 恢复当前文档到某历史 revision（写入新 revision 并切换为 current）
  - 从历史 revision 另存为新草稿（fork）
- 在生成闭环中保留冲突与失败可见性，不破坏 confirm 工作流。

### 2.2 非目标

- 发布到 Space、在线协作、draw 联动、多分支同文档合流、复杂 diff 合并不在本阶段。
- 不改已有文档审核与任务/权限模型。

## 3. 影响范围

- 后端 API：`pkg/api/doccreation`（路由、service、dto）
- 前端工作台：`web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 类型：`web/app/src/lib/api.ts`
- 自动化验证：`scripts/` 增加/复用 API 冒烟脚本

## 4. 验收标准

- `apply` 模式可切换，并在自动模式下完成生成后自动提交 proposal。
- 计划 JSON 字段可读、可编辑、可保存，编辑错误能被校验并提示。
- 历史 revision 支持“恢复到当前文档”和“另存为新草稿”，并且两条路径均产生日志型 Revision。
- 所有变更在独立服务实例（非 main 共享）验证通过。

## 5. 结论

- 已进入完整 PRD 阶段开发。
- 当前任务属于 A 级，需补齐 01-05 文档并按顺序执行。
