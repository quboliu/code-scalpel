# 01 - 需求分析（主页 hero 文案重设计）

- Task ID：202605240833-home-hero-copy-redesign
- 日期：2026-05-24
- 任务级别：A 级（前端 i18n 文案改动 + 微调 hero 排版；零后端）
- 入口：`http://192.168.67.3:3000/`

## 需求背景

用户原话：

> 在保持主页颜色背景风格的前提下，重新设计 http://192.168.67.3:3000/ 这个主页，尤其是文字的设计，当前的"Code Scalpel 把包、文件、函数与调用路径映射到同一份工作模型里，让团队能追踪影响、解释架构，并把难读的系统转成可行动的知识。"以及"看清一个代码库真正如何运转。"的这些文本，太蠢了。

明确两条要求：

1. **保留主页颜色 / 背景风格**（不动 `bg-[#fbfbf8]` 浅米白底、不动 hero 右侧预览框、不动模块卡片配色）
2. **重写文字** —— 用户用了"太蠢了"形容当前文案，意味着诉求是"专业 / 有差异化 / 不像 AI 产品大杂烩"

## 目标

1. **重写 hero 三段核心文案**（kicker + heroTitle + description），中英双语
2. **顺带修订其他主页"蠢"文案**（如 modulesTitle "从合适的工作台开始"、modulesDesc "每个模块都是同一语义平台上的聚焦入口"），同等审视
3. **保留排版骨架**（kicker pill + h1 + p + 双 CTA + 3 列 stats + 右侧预览框）
4. **不引入新组件 / 装饰**（"颜色背景风格不变"）

## 非目标

- 不改 hero 右侧预览框（git repo 模拟 UI、调用路径线、Agent 摘要卡）
- 不改 4 个模块卡（Code / Diagrams / Tack / Workbench）的卡片视觉，仅文案可改
- 不改导航 / footer / Advisor widget
- 不引入新色系、新字体、新背景图
- 不改后端、不改 schema

## 输入

- 现状文案：`web/app/src/lib/i18n.tsx` 中英文 `home.*` key（zh: 1087-1138；en: 249-299）
- 现状 hero 渲染：`web/app/src/app/page.tsx:93-205`
- 用户原话（"太蠢了"）= 明确否决信号

## 输出

- 01/02/03/04/05 + commands.md
- 中英文文案重写（i18n.tsx）
- 可能的 hero 排版微调（如字号 / 间距，但不改骨架）

## 影响范围

| 层级 | 影响 |
|---|---|
| 后端 / DB | 无 |
| API | 无 |
| i18n | 中英文 `home.kicker / home.heroTitle / home.description` 等 key 改值；可能新增 1-2 个 key（如 `home.heroTitleAccent` 高亮词） |
| 排版 | 可能微调字号 / 间距，但 hero 整体结构不变 |
| 用户认知 | 第一印象升级；现有 URL / 路由不变 |

## 约束条件

- 文案必须中英对应、风格统一（不能英文俏皮中文严肃）
- 中文不能照搬英文直译（"actionable knowledge" 不能译成"可行动的知识"这种生硬词）
- 不能用"赋能 / 闭环 / 生态 / 智能化"等中文互联网套话
- 不能用 "transform / leverage / empower / unlock the power of" 等英文套话
- 不能堆技术名词（"图谱 / Worker / IR / 调用路径"等行话留给 description 后段或 stats）
- hero title 中文 ≤ 16 字；英文 ≤ 8 词
- description 中文 ≤ 60 字；英文 ≤ 30 词

## 验收（AC）

| # | 项 | 期望 |
|---|---|---|
| AC1 | heroTitle 改写后中英文都比原文短 / 更有力 / 不抽象 | ✅ |
| AC2 | description 改写后两短句或一短句，去行话 | ✅ |
| AC3 | 排版颜色背景风格未变 | ✅ |
| AC4 | 中英文风格一致 | ✅ |
| AC5 | tsc / vitest / docker rebuild / `/` 200 全过 | ✅ |
| AC6 | 用户实测主页第一印象「不再蠢」 | ⏳ |
