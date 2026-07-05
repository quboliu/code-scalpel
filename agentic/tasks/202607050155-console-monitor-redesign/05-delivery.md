# 05 交付 — console-monitor-redesign

已闭环。交付：viz 八件套（零依赖 SVG，dataviz 校验色板）、指标注册表模式（新增指标/趋势系列 = 追加一条配置）、/tack 配置资产台账、/tasks 运行仪表盘、agent/services KPI 卡套件化（调用点零改动）、后端 /observability/timeseries（series 按 key 寻址，向后兼容扩展）。
遗留（如实）：两页三套 i18n 混用的存量未全量归一（新代码走内联双语与现状一致，全量归一另立任务）；tools/skills 等五个子页的孪生代码合并列二期；StatusStrip 组件本轮未消费（预留给 routines 行内运行历史）。

## 追加交付（HF 布局范式 + 模型页，2026-07-05）

- SectionTabs 横向一级导航上线（TACK/Monitor 双模块）；Skills 合并 Workflows（执行模式纵向筛选 + ?mode= 深链接 + 策略卡步骤展示 + 旧路径重定向）；Skills 页筛选转纵向左栏（HF 范式）。
- 「模型」页（/tack/models，LLM Config 更名）上线：模型池（能力多标签，多模态一条多签；点标签设该能力默认）+ 19 个真实功能点绑定（清单来自后端调用点逐包扫描，含 source 对账路径；下拉仅列具备所需能力条目；参数按功能点注册）。generation/embedding 接后端真实配置；其余蓝图模式本地暂存并页首明示；后端接入需求四条已登记 docs/backend-requests.md。
- live 验证：19 功能点/2 池条目渲染、纵向 rail 3 组、Monitor 顶部五 tab、console error 0（截图 r7-*.png）。
- 剩余收尾（下一批）：tools/memory 两页筛选转纵向 rail（同 skills 模式）；routines/all 页顶部原有横向 chips 酌情并入左栏。

## 追加交付（工业级密度与色彩批次，2026-07-05）

- tools：卡片→高密度表格（分类色点/RO·并发徽标/调用·均耗时·错误率真实观测列/参数行内展开），筛选纵向 rail；live 曾暴露 parameters=null 白屏，已兜底修复并复验（55 行渲染、console error 0）
- tasks/agent：会话卡片→八列工业级表格；补前端从未消费的 tokens_by_phase 环形图
- tasks/routines：每条例程加近期运行 StatusStrip 色带（hover 状态/耗时/时间）
- memory：筛选转纵向 rail（范围/类型/来源）；models：池条目加 provider 可用性状态点
- 查漏已补 3 项（tokens_by_phase / 运行色带 / provider 可用性）；建议后续监控点：例程下次运行倒计时列、Profile 卡观测专区（getProfileCards 数据已有）、队列深度趋势入时序端点

## 追加交付（色彩语义系统，2026-07-05 晚）

用户点名 models 页黑灰白难辨、字淡且小。落地色彩语义系统：7 模块固定色相（分节头 tinted 徽章 + 行左色条 + 左栏色点）、8 能力语义色 chip（池条目/行内标签/筛选一致），参数标签 10px·gray-400 → 11px·gray-600 加粗、输入框加宽加深。live 复验：7 分节渲染、console error 0，截图 r9-models-colored.png 对比用户红框截图质变。该色彩 token 体系（模块色/能力色）已注册表化，后续页面复用同一语义。

## 追加（2026-07-05 晚二）：按用户反馈去彩虹左边条 → 19 个功能点专属彩色图标（模块色 tinted 芯片承载）+ 卡片边线加深（gray-300/80）。live 复验 7 分节 / console error 0。

## 追加（2026-07-05 晚三）：工具目录双语化 + 字号普升
- 新增 `tack/tools/lib/toolI18n.ts`：54 工具 + 148 参数的人话中英文案覆盖表（后端 description 是 Agent 契约原文、中英混排，不再直排目录页）；未覆盖条目回退原文；展开面板保留「Agent 契约原文」折叠。
- 工具表字号：名称 12→14 semibold、描述/分类/指标 11→13 且加深、参数表 11→13；同修 skills 角色定义 pre、memory 内容行、models 参数标签、agent 会话表、hooks 行。
- live 复验（zh cookie）：list_files/generate_with_template 等英文源工具描述与参数说明均已中文显示、无英文泄漏，「Agent 契约原文」可展开，console error 0；en locale 亦为人话英文版。
