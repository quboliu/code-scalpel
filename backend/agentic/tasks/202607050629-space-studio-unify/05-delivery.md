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
