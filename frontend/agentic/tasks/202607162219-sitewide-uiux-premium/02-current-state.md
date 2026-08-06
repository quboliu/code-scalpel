# 02 现状分析：全站 UI/UX 商业化差距审计

- **审计方式**：Playwright 真实登录（admin@codescalpel.local，BFF cookie），live 栈（edge :8000）28 页全量截图 + console error 采集 + 原生控件清点。截图存 scratchpad/audit/shots/，报告 report.json。
- **结果概览**：28 页 0 失败；1 页 console error（tasks-all ×2 429）；原生 select 分布：tack-models 19、tack-llm 10、codesets/new 2、三个列表页各 1。

## 一、bug 级 / 模板残渣（P1，必须修）

1. **tasks/routines 统计卡是模板残渣**：三张卡标题全为「Metric」，右上角「Routines」，底部再重复一枚同名 chip。根因：`routines-ui.tsx` 的 KpiCard 把通用 `AssetCard`（资产卡）硬套成统计卡，typeLabel/updatedLabel/tags 全是错位语义。Monitor 总览页已有正经 `viz/StatTile`。
2. **doc-collections 搜索框塌缩**：顶部搜索输入被压到只显示「Fi」两个字母的占位符宽度，基本不可用。
3. **graph 页 SCHEMA 面板永驻灰骨架**：左栏 SCHEMA 下方一块灰色骨架块，无内容、无空态、无文案（待侦察根因：loading 卡死或空数据无分支）。
4. **tasks-all 打开即 429 ×2**：仪表盘轮询触发限流，console 红字。商业产品不允许打开页面就报错。
5. **market 卡片标题颜色不一致**：prometheus 卡标题蓝色、其余黑色（疑 visited/条件类）。

## 二、UX 商业化差距（P1~P2）

6. **Account 会话列表是垃圾数据展示**：每行「node + 172.18.0.1」——根因已坐实：BFF 代理（app/api/cs、auth 路由）不转发原始 User-Agent / X-Forwarded-For，后端记下的是 Node fetch 的 UA 和 docker 网桥 IP。且无逐会话撤销（待确认后端 API）。时间为绝对时间戳，无相对时间；无 loading 骨架。
7. **Studio 空态荒地**：旗舰界面首屏中央一行灰字「Select a file on the left, or create a new draft.」，无图标、无 CTA、无模板/最近文件引导。
8. **Space 空态同病** + 顶部一条开发者口吻长横幅（「项目空间 · 只读预览 —— 查看/上传/删除随时可用；改内容点文件右上『编辑』跳转 Studio」）。
9. **tack-llm**：Timeout 直显 Go duration 原文「5m0s」；API Key 标签与「leave blank to keep」占位组合费解；原生 select ×10。
10. **tack-models**：顶部 info 横幅全是内部行话（Blueprint mode / tracked in docs/backend-requests）；「click a tag to set default」灰字提示裸露；原生 select ×19（unbound (follow default)）。
11. **tack-memory**：每行右侧 Promote/Delete 两枚 ghost 按钮竖向堆叠，行密度低、动作区凌乱。
12. **codesets/new 弹窗**：Project Name focus 是生硬 2px 黑边；Primary Language 原生 select。

## 三、质感层（P2）

13. **原生控件全站裸奔**：排序 select（codesets/doc/diagram 三列表）、Size (entities) 裸 range 滑杆（粗黑条）、tack 全家 select ——全部默认 UA 样式，与已建立的卡面/药丸语言脱节。
14. **markdown inline code Notion 粉全站残留**：上任务只在 .paradigm-markdown 域内中性化；codeset 阅读视图正文里粉/红 inline code 仍与蓝 accent 打架。
15. **diagram-sets 卡片解剖不一致**：同一网格里，有的卡有「引擎 eyebrow + 标题 + tag」完整卡头，有的只有裸缩略图无任何 meta；缩略图长宽失衡（超宽图压成细条）。
16. **graph inspector 空态 / 工具栏**：右栏「No node selected」plain 虚线框；工具栏 13 枚裸图标无分组分隔。（工具栏分组本轮可选）

## 四、明确不动 / 低优先

- 范式六界面（上任务已精修）；landing / login / register（完成度已高）；codeset 阅读视图与 files 代码视图主体（质量好）；G6 图节点彩虹配色（引擎级改动，风险大，本轮不动）；「未命名文档」数据清理（内容问题非 UI）；skills 页（已达标）；monitor overview / agent sessions（达标，仅受益于共享控件重皮）。
- codesets 列表出现重复卡「sandbox-verify-go」×2 属数据层，非本任务。

## 五、可复用资产

- `viz/StatTile`（monitor 总览统计卡）、`hf/EmptyState`（已有空态组件，样式够用）、`ui/select.tsx`（shadcn Select 存在但使用面待查）、`--cs-accent`/`--cs-paradigm-*` tokens、范式任务确立的卡面语言（rounded-2xl + ring-gray-200/80 + 静息影 + hover 序列）。
