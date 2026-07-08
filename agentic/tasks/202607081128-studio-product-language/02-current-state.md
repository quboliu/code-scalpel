# 02 现状分析：Studio / Workbench 命名漂移

## 当前事实

- 前端 `src/components/studio/CONTEXT.md` 已定义：
  - `Studio` 是 global creation workspace。
  - `Workbench` resolved：Studio 是创作 surface，Code view 是代码阅读 surface。
- 前端 `next.config.js` 已将 `/workbench` 和 `/workbench/:path*` permanent redirect 到 `/studio`。
- `202607050629-space-studio-unify` 的交付文档确认：
  - `/codesets/[id]/space` 采用 StudioShell 的 readOnly 模式。
  - 点击 Space 编辑跳 `/studio?space=<projectId>&path=<path>`。
  - `/studio` 默认态是“我的空间 / My space”。
- 后端 commits 中已有 `feat(studio): studio_node workspace tree`、`docs(space): Space×Studio 统一验证与交付文档` 等提交。

## 当前冲突

- `CONTEXT.md` 的资产模型段仍写：
  - “旧 Studio 概念作废”。
  - “旧词 Studio 不再使用”。
  - “新前端不保留 Studio 产品入口或兼容入口”。
- `CONTEXT.md` 多处仍把创作草稿称为 Workbench 草稿。
- README 模块表仍把 Workbench `/workbench` 作为产品入口。
- ADR 0013 的 R2 修订把 “Studio→Bucket” 写成目标态，但未区分“旧 Studio 资产聚合语义作废”和“`/studio` 创作工作台保留”。

## 结论

需要新增一个产品语言 ADR：旧 Studio 的“资产归属聚合 / 公共库”含义被拒绝，但 `/studio` 作为 creation capability host 是当前正式 Interface。Workbench 是历史 alias，后续新增后端命名必须冻结。
