# 现状分析

## 文档信息

- Task ID: 202605211225-hf-typography-alignment
- 日期: 2026-05-21

## Hugging Face 调研来源

页面:

- `https://huggingface.co/`
- `https://huggingface.co/models`
- `https://huggingface.co/datasets`
- `https://huggingface.co/docs`

截图:

- `screenshots/hf-home.png`
- `screenshots/hf-models.png`
- `screenshots/hf-datasets.png`
- `screenshots/hf-docs.png`

结构化字体数据:

- `research/hf-typography.json`
- `research/hf-home-nav-refinement.json`

## Hugging Face 字体结论

通过 Chromium computed style 读取，四个页面的 body、header link、search input、卡片、Docs 区块均使用同一套 sans 字体栈:

```text
"Source Sans Pro", ui-sans-serif, system-ui, sans-serif,
"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"
```

关键字号和字重:

- 全局正文: 16px / 24px / 400
- 顶栏品牌和导航: 16px / 24px / 400
- 追加读取首页顶栏源码与 computed style 后确认：Hugging Face 顶栏链接为 16px / 24px / 400，颜色为纯黑，整体靠字体 family、纯黑文本和宽松间距获得清爽感。
- 顶栏搜索框: 16px / 24px / 400，高约 36px
- 首页 hero H1: 48px / 48px / 700
- 首页 hero 描述: 18px / 28px / 400
- 首页 Trending 小节标题: 18px / 28px / 600
- Models / Datasets 页面标题: 18px / 28px / 400
- Models 列表条目: 16px / 24px / 400
- Docs 页面 H1: 24px / 32px / 600
- Docs 分组 H2: 20px / 28px / 600
- Docs 卡片标题: 16px / 24px / 600

设计特征:

- 字体本身比 Inter 更温和，字面更宽松。
- 顶栏不是小字号后台导航，而是正常 16px 链接。
- 字重克制，大量使用 400 / 600，极少依赖 700+。
- letter-spacing 为 normal，没有负字距。
- 列表页标题非常轻，不用大而重的后台 Dashboard 标题。

## 当前项目现状

全局字体:

- `web/app/src/app/layout.tsx` 使用 `Inter` from `next/font/google`。
- `web/app/tailwind.config.js` 中 `fontFamily.sans` 为 `var(--font-sans), Inter, system-ui, sans-serif`。

顶栏:

- `web/app/src/components/layout/top-navbar.tsx`
- Header 高度为 56px (`h-14`)，Hugging Face header 约为 64px。
- 品牌文字和导航项为 `text-sm`，即 14px。
- 导航 active 状态使用较明显的 pill。

首页:

- `web/app/src/app/page.tsx`
- 顶部导航为 `text-sm`。
- Hero H1 最大到 `sm:text-6xl`，比 Hugging Face 首页 48px 更大。
- 字体为 Inter，所以整体更硬。

Codesets:

- `web/app/src/app/(dashboard)/codesets/page.tsx`
- 页面标题使用 `text-[28px] font-extrabold`，明显重于 Hugging Face Models / Datasets 的 `18px / 400` 风格。
- 搜索、统计、卡片标题大量使用 13px / 15px，显得细碎。

## 已知问题

- 全局字体和 Hugging Face 不一致。
- 顶栏字号偏小，不像 HF 的公开站点导航。
- Codesets 页标题和按钮字重偏后台系统。
- 业务卡片内部文字偏小，扫描性不如 HF 列表。

## 可能受影响的上下游

- 受影响: 全站文字观感、导航高度、首页、Codesets 页。
- 不受影响: API、认证、数据流、Worker、数据库。
