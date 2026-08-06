# 05 交付总结：全站 UI/UX 商业化精修

- **task-id**：202607162219-sitewide-uiux-premium
- **状态**：已闭环（代码已部署 live，质量门与症状级验收均通过；本轮执行 commit 与 push）

## 交付内容

### 共享控件层（root fix，一处改全站升）
- `globals.css`：新增 `.btn-primary`（黑实底主 CTA）、`.cs-select`/`.cs-select--block`（原生 select 统一皮：自定义 chevron + hover/focus 环，行为保持原生）。
- `ui/input.tsx` / `ui/select.tsx`：近黑双圈 focus → 品牌蓝软环；Select 加 chevron。
- 落点：四列表排序 select、codesets/new、tack-llm ×10、tack-models、routines 表单 ×3；Size 滑杆 accent 化。

### 模板残渣清除（AssetCard 误用族）
- routines KpiCard → `viz/StatTile`；services 三区卡片全部重做为专用卡。

### UX 商业化
- **Account**：BFF（login/refresh/api-cs 三处）透传 User-Agent + X-Forwarded-For，后端零改动，会话列表从「node/172.18.0.1」变真实「Chrome · Linux · 真实 IP」；呈现层 UA 友好解析、相对时间、骨架、卡面升档。
- **Studio/Space 空态**：品牌化空态 + 新建 CTA（复用现有创建链路）；space 只读横幅改一句话双语（原硬编码中文长文）。
- **login/register**：主 CTA 升 `.btn-primary`；删「demo 账号已预填」假文案与「Forgot password?」死链（从未有功能）。
- **空态分支修正**：tack hooks/memory 零数据不再误说「调整搜索词」。
- **tack 控制台**：Go duration 人话化、models 行话横幅重写、memory 行动作横排。

### bug 级
- **429 归零**：轮询 15s 统一 + queryKey 收敛 + 429 不重试（前端）+ observability 限流 burst 6→12（后端）。
- **doc-collections 搜索框塌缩**：`flex-1(basis 0)` 不触发换行的布局根因，basis+min-w 根治（40px→254px）。
- **graph SCHEMA 面板**：补 error/空态分支（i18n ×6）；**性能根因** Neo4j 339 万 Entity 无单属性 project_id 索引 → 端点 5193ms→104ms，索引固化 `EnsureIndexes`。
- **inline code Notion 粉全站中性化**：markdown-font.css / studio-v2.css 声明源头改 token，范式补丁退役。
- **diagram 卡解剖统一**：常驻 meta footer。

## 变更范围

- 前端 ~30 文件（呈现层 + BFF 头透传 + 1 测试断言更新 + messages ×6）；后端 2 文件（router.go burst、client.go 索引一行）。
- 零功能损失：全部单测绿、gate 全绿（含 ST 冒烟 4/4 真实栈）、行为路径不变。

## 明确不做 / 遗留

- **逐会话撤销**：后端无 `DELETE /auth/sessions/:id` 路由（service 层 RevokeSession 已存在），不在前端造假按钮；建议后续任务补薄 handler + 前端按钮。
- G6 节点彩虹配色（引擎级）、graph 工具栏分组、schemaReader「文本再 regex 回 JSON」的怪层：均未动，候选下轮。
- 「未命名文档」空壳卡是数据质量问题，非 UI。
- market 标题颜色问题经证伪撤项（hover 态误判）。

## 回滚

前端 revert 单 commit；后端 burst 改回 6、`DROP INDEX idx_entity_project`（在线操作，无数据风险）。
