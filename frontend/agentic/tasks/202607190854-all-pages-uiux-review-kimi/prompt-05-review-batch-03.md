# 继续最终文档：深评 P21—P30

继续同一 Kimi K3 session，只编辑既有最终文档，不碰其他文件，不调用子 agent，不启动服务。保留已有内容，将 P21—P30 的占位标记替换为同等实施级深度评审。

本批页面：

- P21 `/paradigms/codeset`
- P22 `/paradigms/diagram`
- P23 `/paradigms/document`
- P24 `/paradigms/draft`
- P25 `/paradigms/fuse`
- P26 `/skills`（redirect）
- P27 `/studio`
- P28 `/tack`
- P29 `/tack/hooks`
- P30 `/tack/llm`

P21—P23 虽复用 `ParadigmSpacePage`，仍必须按 codeset/diagram/document 三种用户心智、实例类型、筛选与入口分别写独立建议，禁止“同上”。P27 必须覆盖 Studio 的文件树、标签页、编辑器/画布、AI composer、deep link、空态、长滚动/fixed UI、键盘和移动端；保持现有产品能力。P26 评估 redirect。其余章节遵守第一批的所有最低深度要求。

本批门禁：

- 先读取每个入口、真实 delegated page、直接子组件/hook/API/i18n 与相关测试；凡源码可查的事实必须查清，正文不得残留“待核查/需确认/未展开/可考虑”。
- P21—P25、P27—P30 每页至少 6 个具体文件级实施项 + 6 个可量测验收标准；P27 复杂度高，至少 10 个实施项 + 10 个验收标准。每项写准确文件、改动、理由、依赖/后端边界，禁止虚构接口。
- P21—P23 可以共享根治项，但每章必须说明该 kind 的独有对象类型、入口参数、筛选/编辑/发布任务和风险，不能复制同一段落冒充逐页评审。
- P24/P25 要追踪 P05/P15 等入口传入的 `?assets=` 或其他 deep link，到真实消费、非法/过量参数、恢复路径与移动端交互。
- P26 必须核对 redirect 类型、历史栈、目标 `/tack/skills` 是否存在及别名兼容价值；不得为了“美化”把 redirect 改成中间页。
- P27 必须审计真实 StudioShell 依赖和 ST 覆盖边界；建议中写明实施后门禁 `npm run test:st:smoke`、验收 `npm run test:st`，但本批不得实际启动服务或运行真实 LLM 测试。
- P28—P30 要区分真实后端数据、前端暂存/默认值与不可用能力；不得把蓝图数据写成已持久化事实。
- 延续既定明亮 Vercel/Stripe 设计语言、黑色仅用于组件/CTA、蓝色 accent；零功能损失，不碰 `:3000`，不改产品代码。
- 写完更新覆盖矩阵 P21—P30 状态；只去掉本批占位，P31—P41/D1—D5 仍保留待后续标记。

完成后只输出批次摘要和仍待补的编号范围。
