# 05 交付总结：W2 i18n 四语言 locale

## 实施
- **翻译**：4 个并行 sonnet subagent，每个产出独立文件 `locales.<code>.ts`（`export const <code>CardsLocale: CardsLocale`），各 ~685 行、全部 key 译齐。
  - 文件：`locales.ja.ts` / `locales.ko.ts` / `locales.ru.ts` / `locales.zh-TW.ts`。
  - 防卡死：每个 agent 只产出自己一个文件、不 build/不 commit、**绝不 spawn 嵌套 subagent**（首轮单 agent 就是栽在嵌套派发上 hang 死）。
- **接线**（主持人工）：`locales.ts` 顶部 import 4 文件、`CardsLocaleCode` 扩为 `'zh'|'en'|'ja'|'ko'|'ru'|'zh-TW'`、`getCardsLocale` 改 6 路 switch、`resolveCardsLocaleCode` 接受 6 code、新增导出 `CARDS_LOCALE_OPTIONS`（code+原生名）。
- **切换 UI**：新增 `CardsLanguageMenu.tsx`（照 CardsThemeMenu 模式：useRef/useEffect 点外关闭 + Esc、复用 themeMenu CSS 类），CardsHeader 把 2 路 flip 按钮换成该 6 路下拉（移除不再用的 `Languages` icon import）。
- **测试**：`ua-cards-parity-smoke` 的 language switch 断言更新为"点开下拉→选 English→断言英文 UI"（同语义、未弱化）。

## 验证
- **TS 完整性门禁**：`npx tsc --noEmit` 对 4 locale + 接线 + 新组件**零错误** —— 证明每个语言 key 全齐、类型全对。
- `npm run build`：production build 通过。
- `npm test -- ua-cards`：58 文件 268 用例全绿。
- **真翻译抽查**：ja 概要/学習/構造、ko 개요/학습/구조、ru Обзор/Изучение/Структура、zh-TW 概覽/學習/結構（正确繁體台灣用語，非简转）；`appName` 保留产品名英文。
- **live（部署 :3000 真实 Chromium）**：dogfood 上语言下拉出 **6 个选项**（中文/English/日本語/한국어/Русский/繁體中文），切到日語后 UI 真变日文（persona overview "概览"→"概要"），**console error 0**。

## 收口
W2 完成 → UA Cards 规划内**桌面功能面对标全部清零**。剩余仅延后项：zh/TS 包归属（上游，主动延后）+ native 质量持续对账。

## 异常与处理
首轮单 agent 翻译卡死（挂在嵌套 spawn），人工诊断（40 秒磁盘采样 + transcript 12 分钟静默）后 TaskStop 杀掉；改 4 并行 + 主持拼装。期间撞用量上限（2:20pm 重置），但发现文件已写出、限额已解，直接拿现有文件拼装，未重译。
