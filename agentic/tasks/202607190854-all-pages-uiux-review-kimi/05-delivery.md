# 05 交付说明：Kimi K3 全页面 UI/UX 升级评审

- **task-id**：202607190854-all-pages-uiux-review-kimi
- **交付状态**：评审与实施方案完成；产品实现尚未开始。

## 主要交付物

1. `06-kimi-all-pages-uiux-upgrade-review.md`
   - 由 Kimi Code K3 在同一持久 session 中生成并修订。
   - 覆盖 41 个 route template、5 个特殊 UX 表面及 11 条配置/兼容导航规则。
   - 含逐页文件级实施项、验收标准、跨页共享根本解、覆盖矩阵和 9 个 tracer-bullet 实施切片。
2. `04-verification.md`
   - 记录 Codex 独立执行的集合对账、内容门禁、源码事实审计与安全边界。
3. `/home/quboliu/.codex/skills/kimi-code-collaborator/`
   - 可复用的 Kimi Code K3 协作 skill，固化参数确认、session 续接、活性监控、共识、分批写作和审计纠偏流程。

## 建议使用方式

实施团队应先阅读主文档的设计语言护栏与跨页根本解，再按 tracer-bullet 顺序推进；每个切片只在其前置共享能力与验收门禁完成后进入下一阶段。逐页章节是文件级实施规格，不应脱离跨页组件、token、状态模式与验证矩阵单独打补丁。

本轮没有修改、部署或验证产品代码。后续真正实施 UI/UX 升级时，应另开实施任务，按仓库纪律完成设计决策、前端真实路径验证、Puppeteer/DOM/console 门禁；涉及 Studio 时同时执行相应 ST smoke 与全量验收。

## 审计责任边界

- Kimi K3 负责主评审文档的文字与方案产出。
- Codex 负责页面共识、源码对账、逐批 review、遗漏/矛盾回传及最终验收。
- 发现的问题均回到同一 Kimi session 修订主文档；Codex 未直接代写主评审正文。
