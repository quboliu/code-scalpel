# 01 需求分析 — Draw V3 死代码清理

## 文档信息

- Task ID: `202605180740-draw-dead-code-cleanup`
- 级别: A 级（多文件改动，但纯删除，无新逻辑）
- 创建日期: 2026-05-18

## 一、需求背景

Draw V3 重构（task `202605180029-draw-ui-port-from-smart-excalidraw-next`）将顶层架构从「三栏 + Monaco 常驻」改为「两栏 + Source 浮窗」，DrawShell 重写为只引用新组件。重构当时为了控制改动幅度，未同步删除旧三栏的组件文件。这批文件目前在文件树里挂着，但没有任何活代码 import，属于纯死代码。

V3 任务的 05-delivery.md 把死代码清理列为「遗留待办」首项，本任务把它收口掉。

## 二、目标与非目标

### 目标

- 物理删除经审计确认无任何活引用的 4 个 `.tsx` 文件（约 447 行）
- 顺手清理掉其它活代码里指向被删文件的注释残骸（仅 2 处）
- 删除后通过：tsc 无新增错误；前端可构建；puppeteer smoke 31/31 维持全绿

### 非目标

- 不动 hooks/lib 子目录（已审计：均为活代码）
- 不动 library/DiagramCard.tsx 和 library/TagFilter.tsx（被 DiagramLibrary modal 和 /diagram-sets 页活用）
- 不涉及任何样式 / 接口 / 数据库变更
- 不做 dead code 自动化检测工具引入（unimported / knip 等，留另起任务）

## 三、输入输出

- 输入：V3 现存代码树 + 任务 202605180029 的 Explore 子代理审计结论
- 输出：4 个文件被 git 删除；2 处注释更新；通过验证后 commit + push

## 四、影响范围

| 范围 | 影响 |
| --- | --- |
| 构建 | 删除文件不应触发 tsc 报错（无活引用）|
| 运行时 | 不影响 6 引擎渲染、模板库、Source 浮窗、dark mode |
| 路由 | 不影响（`/draw`、`/diagram-sets` 不变）|
| 数据 | 无 |
| 接口 | 无 |
| 部署 | 无（不需要重启 server，仅 frontend 重新 build）|

## 五、约束条件

- 删除前必须用 grep 二次确认每个文件「在仓库全局范围内无 import」
- 注释里出现的文件名（如 `DiagramLibraryPanel`）必须区分是「真 import」还是「文字提及」，仅前者算引用
- 必须保留 V3 任务一切已通过的验证基线：tsc 干净 + puppeteer 31/31 + 接口冒烟

## 六、风险点

- ProjectSidebar 名字含 "Sidebar"，可能与未来「sidebar dock」需求重名 → 用 git 删除即可回滚，必要时新版本独立命名（`DrawSidebar` 等）
- 删除后 IDE 缓存可能短暂报错，需要 reload window
- 极低概率：某个未被 grep 的动态 import / 字符串拼接路径还在引用 → 通过运行时 smoke 兜底
- diagram-sets/page.tsx 注释引用 `DiagramLibraryPanel` 作为对照文档 → 改为「与 /draw 模板库 modal 的差别」

## 七、验收标准

| ID | 描述 | 证据 |
| --- | --- | --- |
| **B1** | `web/app/src/app/(dashboard)/draw/` 下 4 个目标文件物理消失 | `git status` |
| **B2** | grep 仓库全局，无任何 `.tsx`/`.ts` 文件 import 这 4 个 module | grep 输出空 |
| **B3** | `npm run build`（或 dev 构建）无新增错误 | 构建日志 |
| **B4** | drawv3-smoke 容器 frontend 重 build + 重启后，`node scripts/draw-v3-ui-smoke.mjs` 仍 31/31 全绿 | smoke results.json |
| **B5** | `/diagram-sets` 页面 + `/draw` 页面在浏览器中仍可加载 | curl 200 / smoke 截图 |
| **B6** | 2 处注释残骸已清理或更新 | grep 无 `DiagramLibraryPanel` 字符串 |
| **B7** | 任务 5 份交付文档齐全 + commit + push | git log |
