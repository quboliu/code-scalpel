# S2b 前端需求基线

## 基线

本切片的唯一范围基线是：

`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202607142230-paradigm-bilink-redesign/03-design.md` **§13「S2b 前端实施映射」**。

像素细节以同任务的 `ui-prototype.html` 为参照：灵魂条取 `#/soul/2`，详情页取 `#/detail`，货架取 `#/shelf`。

## 目标

让范式在前端具有三个可见面：

1. 资产头部的统一 `ParadigmSoulStrip`。
2. 可由灵魂条与货架进入的 `/paradigms/[id]` 详情页。
3. My Assets 语义下的 `/paradigms` 范式货架。

## 实施范围

- 同步本仓 OpenAPI 规格并生成类型；新增 paradigms API 域，覆盖 list/get/update、versions list/freeze、links list/create/delete 与 by-asset extraction。
- 实现完整条/紧凑 chips 两种形态，以及就绪、生成中、失败三态和就地抽屉。
- 挂载到 codeset 详情、文档编辑器、图集详情的真实头部，异步查询不阻塞主页面。
- 以模块系统 manifest/runtime 注册范式路由，不贡献顶层导航。
- 实现详情正文、元信息、历史版本、反链、四字段编辑、系统范式编辑确认、冻结和 Markdown 导出。
- 实现货架卡片、类型/出身筛选、空态及 zh/en 词条。
- 补充 SoulStrip 与详情编辑确认的 Vitest 覆盖。

## 明确不做

- Composer `@` 选用器与生成注入（S4）。
- 手创、圈选、融合画布（S5）。
- Market、Fork、发布（S6）。
- 顶层导航入口。
- Studio 生成与保存流程改动。
- 任何后端改动。

## 交付门禁

- `npm run gate` 全绿；Studio 路径变更触发 ST smoke 属正常门禁。
- 不执行 Docker 操作，不 push。
- 按 API、SoulStrip/挂载、详情模块、货架/i18n、任务文档分批提交；当前环境如无法写入 Git worktree 元数据，须明示记录并留待环境解锁。
