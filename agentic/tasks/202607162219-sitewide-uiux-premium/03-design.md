# 03 方案设计：全站 UI/UX 商业化精修

- **task-id**：202607162219-sitewide-uiux-premium
- 基调不变：Stripe/Vercel 亮模式，黑只上组件，`--cs-accent` 蓝系；本轮只做「升档 + 补全 + 去残渣」，不引入新设计语言。
- 原则：同族病灶回共享组件根治（AssetCard 误用、原生 select、空态），不在调用点逐个打补丁。

## S1 共享控件层（root fixes）

### 1.1 `.btn-primary`（globals.css 新增）
`.btn` 现为幽灵按钮却被登录/注册当主 CTA 用。新增：
```css
.btn-primary { @apply inline-flex items-center justify-center gap-1.5 rounded-lg bg-gray-950 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-gray-800 active:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-gray-950 dark:hover:bg-gray-200; }
```
落点：login/register 提交钮（保留尺寸修饰 `w-full py-3 text-base`）。

### 1.2 `.cs-select`（原生 select 统一重皮，不换组件不动行为）
```css
.cs-select { @apply h-8 cursor-pointer appearance-none rounded-full border-0 bg-white pl-3 pr-8 text-[12.5px] font-medium text-gray-700 ring-1 ring-gray-200 transition hover:ring-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-200; background-image:(内联 chevron SVG data-uri); background-position:right 0.6rem center; background-repeat:no-repeat; background-size:0.9em; }
.cs-select--block { @apply h-9 w-full rounded-lg text-sm; }  /* 表单场景（modal/tack 配置） */
```
落点：三列表排序 select、codesets/new Primary Language、tack-llm ×10、tack-models ×19、其余 grep 到的可见 select。行为零变化（仍原生）。

### 1.3 `.cs-range`（Size 滑杆重皮）
`accent-color: var(--cs-accent)` + 细轨道（webkit/moz track 4px 圆角灰轨 + 16px 白底 ring 拇指）。落点：codesets 左栏 Size (entities)。

### 1.4 StatTile 取代 AssetCard 误用（模板残渣族根治）
- routines KpiCard → 直接复用 `viz/StatTile`（Monitor 总览同款），label=Active/Total/Failing，去掉「Metric/Routines/重复 chip」。
- services 页服务卡：去每卡重复「Service Health」eyebrow 与双份 up；卡面 = 服务名 + 描述 + 状态点（emerald/rose）+ Open service；Operator Entry Points 同理去 eyebrow 重复，端口徽章保留。

## S2 空态商业化（EmptyState 复用）

- **Studio 空画布**（CanvasPane）：hf/EmptyState 变体——品牌图标（Studio 笔触 icon）+「从左侧选择文件，或新建一份草稿」+ 主 CTA 组（新建文档 / 新建图 / 白板，复用左栏 New 菜单动作）。涉 studio 路径 → ST smoke 门禁生效。
- **Space 只读预览空态**：同款 EmptyState（icon + 标题 + 副文案 + 「上传文件」CTA）；顶部长横幅改一句话产品口吻（i18n 改文案）：「只读预览 · 编辑请在文件页点「编辑」进入 Studio」。
- **tack-hooks 空态分支修正**：`query ? 'No matching hooks…' : 'No hooks yet + 说明'`（memory 页同模式核查）。
- **graph inspector**「No node selected」套 EmptyState mini 变体（虚线框内 icon+两行）。

## S3 bug 级修复

- **doc-collections 搜索框塌缩**：修 flex/width 根因（侦察定位），保证 ≥160px 可用宽。
- **graph SCHEMA 永驻骨架**：按侦察根因修 loading/空数据分支，给空态或隐藏面板。
- **tasks-all 429**：按侦察定位轮询源，拉长 interval / 加 429 退避（React Query retry backoff 或 refetchInterval 条件化），目标：打开页面 console 0 红字。
- **market 标题颜色不一致**：统一卡标题 class（去 visited/条件蓝）。
- **login 残留文案**：删除 demoHint 段落 + 各 locale key；「Forgot your password?」死链移除（从未有功能，留着是 UX 谎言）。
- **codesets/new focus 黑边**：Project Name 输入改 form-input 同款 focus（蓝 ring），Primary Language 套 `.cs-select--block`。

## S4 Account 页商业化

- **根因修（BFF 头转发）**：login/register/refresh BFF 路由 + `/api/cs` 代理向后端转发 `User-Agent` 原值与 `X-Forwarded-For`（append 客户端 IP）；后端若已读这两个头则无需后端改动（侦察确认中）。
- **呈现层**：UA 字符串 → 友好设备标签（轻量解析：浏览器 + OS；未知→「未知设备」）；绝对时间 → 相对时间（「2 小时前」，hover title 绝对值）；行卡化（rounded-xl ring-gray-200/80）+ Current 徽章前置；loading 骨架 3 行；逐会话撤销按钮仅当后端 API 存在时加（侦察确认中，无则不造假）。
- 三个 section 卡面统一 rounded-2xl ring 语言（现为 border-gray-100 平卡）。

## S5 tack 控制台提档

- **tack-llm**：Timeout「5m0s」→ 人话（`5 分钟` / `5 min`，解析 Go duration 显示层转换，提交仍原值格式）；select 套 1.2；API Key 行文案微调（label 显掩码值 + placeholder 语义拆开）。
- **tack-models**：顶部行话横幅重写为一句用户语言（「新条目与默认设置先存本地，后端持久化上线后自动同步」）；「click a tag to set default」→ tooltip/副文案弱化；select 套 1.2。
- **tack-memory**：行动作 Promote/Delete 改横排 inline（右上角一组 ghost icon+文字钮），行 padding 收紧。

## S6 全站 markdown inline code 中性化

推广上任务的组合选择器方案到全站 markdown 容器（侦察确认容器 class 链）：中性灰底 `bg-gray-100/80 text-gray-800`、去 Notion 粉 #eb5757；作用域限内容渲染容器，不动代码高亮块。

## S7 diagram-sets 卡片解剖统一

侦察确认两种形态分支后：给「裸缩略图」形态补齐 meta 条（引擎 eyebrow + 标题 + tag），缩略图统一 aspect 约束（超宽图 contain + 底色），使同网格卡片解剖一致。

## 验证与交付

- 单测：`npx vitest run` 涉及组件相关文件 + `npx tsc --noEmit`；studio 涉及 → `npm run test:st:smoke`。
- `npm run gate` → `docker compose up -d --build frontend` 部署。
- Playwright 重截同 28 页对比，console error 0（tasks-all 429 消失为验收项）；账号页会话行显示真实 UA/IP 需真浏览器再登录一次取证。
- 实施切片顺序：S1(1.1-1.3) → S3 → S1(1.4) → S2 → S4 → S5 → S6 → S7，每片后跑相关单测；全部完成后统一 gate+deploy+重截。

## 兼容与回滚

纯呈现层 + BFF 头转发（只增不减）；不动 API 契约与业务逻辑。回滚 = git revert 单 commit。
