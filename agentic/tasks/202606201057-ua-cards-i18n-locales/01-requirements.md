# 01 需求分析：W2 i18n 补四语言 locale

## 背景
UA Cards 全量对标（task `202606192243`）的功能 backlog 最后一项。Cards UI 原有 zh + en 两个 locale，对标 UA 原生支持的 ja / ko / ru / zh-TW。

## 目标
- 新增 ja（日本語）/ ko（한국어）/ ru（Русский）/ zh-TW（繁體中文）四个完整 locale。
- 接通语言切换：`CardsLocaleCode` 扩为 6 值，切换 UI 从 2 路 flip 改为 6 路下拉。

## 非目标
- 不做浏览器 locale 自动探测（保留默认 zh，用户经下拉选择）；不动既有 zh/en 文案。

## 约束
- `CardsLocale = typeof zhCardsLocale` 强类型：每个新 locale 必须含全部 key（TS build 强制完整性）。
- 翻译须真翻译、非英文占位；技术标识符（函数名、`?onboard=force`、键盘字母、proto enum、URL）保持原样。

## 验收
- TS build 通过（完整性门禁）；ua-cards 全量回归绿。
- live：语言下拉出 6 选项、切换后 UI 真变目标语言、console error 0。
