# 05-交付

四项需求全闭环（前后端已部署 live 栈）：

1. **Space 页照搬 Studio UI（只读）**：退役自建 SpaceShell 壳层，改用与 /studio
   同一个 StudioShell 的 readOnly 模式。保留查看（md 阅读视图+大纲 / 图表预览 /
   CSV Grid / 图片 / 纯文本）、上传、删除、Lexicon 面板、Cody 页面上下文注入；
   移除编辑/保存/新建/重命名/移动。
2. **Studio Space 切换器**：左树顶部下拉，「我的空间」与「项目空间」分组 +
   图标区分；spaceStore 适配器（ADR-0005 实现 #3）把 project space 映射进
   StudioStore 接口。
3. **编辑跳转联动**：Space 页「编辑」→ /studio?space=&path= 深链自动选中空间
   与文件；编辑经 OCC 原地写回 space（未水合 fail-closed 拒盲写）；AI 创作链
   路对 space 文件降级说明（后端等价入口已记 docs/backend-requests.md 追加项）。
4. **产物路径平铺 + 迁移**：artifacts/<UUID>/<kind>/<name> → artifacts/<name>；
   重跑归档轮替 .v<N>（canonical 恒最新，旧版可手删）；启动迁移含空目录清理与
   artifact_meta 对账改写（465 runs）。

已知 gap（记录非隐瞒）：Studio 对 space 文件的 AI 创作待后端 doc-creation /
draw-agent 提供 space 入口；storage 底栏仍是 studio 静态占位。

## 追加（2026-07-06 晨）
- CSV Grid 固定列宽（140–360 钳制、编辑不回流）+ 自动换行行高自增；live 断言 tableLayout=fixed、40 wrap 单元格。
- 空间切换器 v3（对标用户参考图 Notion 式）：单行紧凑入口 + 当前空间头块下拉（大徽章/元信息/进入项目/Space 页动作）+ 空间列表（语言角标/选中勾/内联搜索）。
- Studio 三栏壳全量双语化（~66 处，zh 三元）；live 复验中文态零英文泄漏、console error 0。
- 全站 i18n 审计完成（约 340+ 处硬编码，分档清单见对话记录），后续批次：graph explorer 子件+notices → map → draw 子件 → landing → strays；space 旧壳组件属死代码走删除而非翻译。
