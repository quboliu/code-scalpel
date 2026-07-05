# 05 交付 — console-monitor-redesign

已闭环。交付：viz 八件套（零依赖 SVG，dataviz 校验色板）、指标注册表模式（新增指标/趋势系列 = 追加一条配置）、/tack 配置资产台账、/tasks 运行仪表盘、agent/services KPI 卡套件化（调用点零改动）、后端 /observability/timeseries（series 按 key 寻址，向后兼容扩展）。
遗留（如实）：两页三套 i18n 混用的存量未全量归一（新代码走内联双语与现状一致，全量归一另立任务）；tools/skills 等五个子页的孪生代码合并列二期；StatusStrip 组件本轮未消费（预留给 routines 行内运行历史）。

## 追加交付（HF 布局范式 + 模型页，2026-07-05）

- SectionTabs 横向一级导航上线（TACK/Monitor 双模块）；Skills 合并 Workflows（执行模式纵向筛选 + ?mode= 深链接 + 策略卡步骤展示 + 旧路径重定向）；Skills 页筛选转纵向左栏（HF 范式）。
- 「模型」页（/tack/models，LLM Config 更名）上线：模型池（能力多标签，多模态一条多签；点标签设该能力默认）+ 19 个真实功能点绑定（清单来自后端调用点逐包扫描，含 source 对账路径；下拉仅列具备所需能力条目；参数按功能点注册）。generation/embedding 接后端真实配置；其余蓝图模式本地暂存并页首明示；后端接入需求四条已登记 docs/backend-requests.md。
- live 验证：19 功能点/2 池条目渲染、纵向 rail 3 组、Monitor 顶部五 tab、console error 0（截图 r7-*.png）。
- 剩余收尾（下一批）：tools/memory 两页筛选转纵向 rail（同 skills 模式）；routines/all 页顶部原有横向 chips 酌情并入左栏。
