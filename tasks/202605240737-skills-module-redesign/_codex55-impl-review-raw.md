1. 设计落地度核查（vs 03-design.md）

Q1 部分落地：`coverGradient(skill.slug || skill.id)` 在 `page.tsx:366`，`getSkillCover` 未再使用，category→lucide 映射在 `skill-visual.ts:15-20`。但设计要求的优先级 `skill.icon → category icon → firstEmoji(name) → category 中文首字` 没落地；`SkillCard` 在 `page.tsx:367` 永远用 category icon，`pickSkillAnchor()` 在 `skill-visual.ts:56-70` 反而未被调用。16:10 也没落地，grid cover 是固定 `h-[112px]`（`page.tsx:481`）。

Q2 基本落地：category 单一 TagPill 在 `page.tsx:383-395`，描述 `line-clamp-3` 在 `page.tsx:497-500`，meta 下沉在 `page.tsx:408-415`、`508-510`。缺口是无描述时仍显示 slug（`page.tsx:501-504`），与“标题下方独立 slug 删除”的方向不完全一致。

Q3 基本落地：system 角标在 `page.tsx:397-405`，无 ring。但 grid 角标放在 `aria-hidden` cover 内，辅助技术读不到。

Q4 部分落地：零数据 chip 禁用常驻在 `page.tsx:210-227`。sticky toolbar 与 doc-collections 对齐为 `top-0 z-20 -mx-6 bg-background/85 backdrop-blur-md`（`page.tsx:201`），但不符合 03-design 写的 `z-30 bg-background/95`。

Q5 部分落地：list 无 cover、40px 渐变块在 `page.tsx:425-466`。缺口是设计写移动端垂直叠放，代码仍是横向 flex 且小屏隐藏 meta/project；图标也不是 white，而是 `text-foreground/70`（`page.tsx:442`）。

2. 与 doc-collections 视觉/代码模式一致性

TagPill 的 inline style 模式一致：skills 在 `page.tsx:386-390` 用 `backgroundColor/color/border`，doc-collections 在 `doc-collections/page.tsx:492-496`、`731-735` 也是 inline。coverGradient 调用方式也一致，都是 `useMemo(() => coverGradient(seed), [...])`，skills 见 `page.tsx:366`，doc 见 `doc-collections/page.tsx:539`。sticky toolbar 的实际样式对齐 doc：两边都是 `sticky top-0 z-20 -mx-6 border-b border-border/40 bg-background/85 ... backdrop-blur-md`。grid hover、rounded、shadow 基本一致，skills grid `page.tsx:477` 与 doc card `doc-collections/page.tsx:548` 同族。

doc-collections 已做但 skills 没做或做反的点：第一，doc 的标题、描述、搜索、tag bar 整体在 sticky 容器内（`doc-collections/page.tsx:207-360`），skills 标题在 sticky 外，滚动后上下文丢失。第二，doc list 是单一 bordered container + `divide-y` + row hover（`doc-collections/page.tsx:403`、`776`），skills list 是一张张带 shadow/translate 的卡，不够同构。第三，doc 用 TooltipProvider/Tooltip 管 hover 预览和控件语义，skills system 提示只靠 `title`，且 grid 内还被 `aria-hidden` 抹掉。

3. 代码质量

React 性能整体可接受：`filtered`、`categoryCounts`、`projectMap`、`coverGradient`、`tagColor` 的 `useMemo` 用法合理。较弱的是 `steps/tools` JSON.parse 在每张卡每次 render 都执行（`page.tsx:372-377`），且未校验数组类型；JSON 是对象或字符串时，`.length` 会得到错误语义。

无障碍不完整：card 有 `role="button"`、`tabIndex`、Enter/Space（`page.tsx:427-432`、`472-477`），但缺少清晰 `aria-label`；`aria-label="技能排列方式"` 放在普通 div 上没有 role（`page.tsx:233-236`）；搜索 input 只有 placeholder（`page.tsx:299-303`）。最大问题是 grid cover `aria-hidden="true"`（`page.tsx:485`）包含 system badge（`page.tsx:488`），导致 `aria-label` 和 `sr-only` 失效。

dark mode 有缺口：金色 system 和 indigo project chip 有 dark variant（`page.tsx:399`、`419`），但 category TagPill 没用 `tagColor().bgDark/fgDark/borderDark`，coverGradient 也没用 `fromDark/toDark`。i18n 方面新增中文硬编码很多，例如 `page.tsx:195-196`、`205`、`235`、`245`、`287`、`302`、`327-328`。当前 skills 本来 i18n 少，沿用可接受，但新增字符串应登记。localStorage 迁移仍工作：v2 读取失败会 fallback v1（`page.tsx:112-124`），只是不会主动把旧 key 写回 v2，风险低。

4. 给修复的 5 条硬意见

1. 应该在 `page.tsx:366-368` 使用 `pickSkillAnchor()` 或等价实现完整 Q1 优先级，不应该永远用 `getCategoryIcon(skill.category)` 忽略 `skill.icon`、`firstEmoji(name)` 和中文首字 fallback。

2. 应该把 `page.tsx:397-405` 的 system badge 移出 `page.tsx:480-488` 的 `aria-hidden` cover，或只隐藏纯装饰背景，不应该把有语义的“内置技能”角标放进 `aria-hidden` 子树。

3. 应该在 `page.tsx:372-377` 对 `JSON.parse` 结果做 `Array.isArray` 校验，不应该用 `as unknown[]` 后直接读 `.length`。

4. 应该在 `page.tsx:386-390` 和 `482-484` 补齐 dark 色值策略，不应该只使用 `tagColor().bg/fg/border` 与 `coverGradient().from/to` 的 light variant。

5. 应该让 `page.tsx:425-466` 的 list 模式贴近 `DocListItem` 的紧凑行容器和移动端信息呈现，不应该把 list 做成独立 shadow 卡并在小屏直接隐藏 meta/project。
