Q1: 选择 A（全切 coverGradient + 内置 icon（lucide））
  Why: 复用已有 tag-color 的 HSL 渐变体系与卡片骨架，结合 category/skill.icon 提供更稳定的语义识别，且省去 8 张旧 SVG 的静态维护成本。
  Trade-off: 丢失部分既有 SVG 的“独特外观记忆”，需要统一补一层 icon 缺失 fallback（如按 category 的默认 icon）。

Q2: 选择 B（category 作为 TagPill，execution_mode + 内置降为小 chip）
  Why: 保留最关键分类识别在首屏高辨识区域，同时把次要状态下沉到角落/底部，避免当前顶部 3 badge 的拥挤。
  Trade-off: 用户短时内看到 execution_mode/项目绑定等细节会更慢，但整体层次更清晰、可扫描性更强。

Q3: 选择 B（右上角浮动 ✨，hover tooltip）
  Why: 不改内容结构情况下实现最明显的官方/自定义识别差异，且对网格与列表模式都一致。
  Trade-off: 大量卡片并列时角标有轻微干扰，需要通过低显著度与 hover 延迟控制视觉噪音。

Q4: 选择 A（sticky 单行，与 doc-collections 一致）
  Why: 与现有改版体系一致，减少学习成本，用户可持续在长列表中保持筛选与视图切换控制。
  Trade-off: 顶部占位更固定，窄屏下要细化间距与优先级顺序，否则会出现拥挤。

Q5: 选择 A（emoji/icon+标题+slug+meta 一行紧凑，无 cover）
  Why: 与 doc-collections list 风格一致，提升密度和滚动速度，信息检索更快，适配 3/4/5 列与列表模式切换。
  Trade-off: 失去当前右侧视觉 cover 带来的“快照式区分”，需靠文本与微交互动效强化识别。

## Top-3 整体方案要点
1. 以统一的 tag-color 渐变 + icon/emoji 体系替代旧封面文件，降低复杂度并统一品牌语言。
2. 优先突出 category 与官方/自定义差异，其他状态信息下沉并弱化，提升可读性与布局弹性。
3. 页面结构保持不变但统一视觉行为（sticky toolbar、compact list）以保留所有功能并减少用户迁移成本。
