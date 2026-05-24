Q1: E，coverGradient + lucide/category icon，skill.icon 可映射时优先
  Why: 与 doc-collections 同源，又能让 skill 的“能力类型”比 emoji 更清晰。
  Trade-off: 放弃 8 张 SVG 的插画辨识度，skill-covers.ts 可先保留但不再作为主视觉。

Q2: A，只保留 category 高亮 badge
  Why: 卡片顶部只表达一个主分类，execution_mode、target_type、工具数、步骤数进入底部 meta。
  Trade-off: 策略/自由模式不再第一眼强提示，但信息层次更干净。

Q3: B，内置用右上角小 ✨/官方 icon chip
  Why: 能区分 system 与自定义，但不破坏统一卡片结构。
  Trade-off: 不像分区方案那样强组织，但避免列表被人为切断。

Q4: A，sticky 单行 toolbar
  Why: 直接继承 doc-collections 的操作模型，搜索、分类、视图切换始终可达。
  Trade-off: 小屏需要压缩或换行处理，信息密度会更高。

Q5: A，40px icon + 标题 + slug + meta，无 cover
  Why: List 模式应服务快速扫描，减少重复视觉噪音。
  Trade-off: 放弃封面带来的品牌感，但换来更高密度和更稳定行高。

## Top-3 整体方案要点

1. Grid 用 coverGradient 建立视觉统一，List 用 icon/meta 提升扫描效率。
2. category 是唯一主视觉标签，其余属性降级为结构化 meta。
3. system 只做轻量标识，不拆分信息架构，保持搜索和过滤结果连续。
