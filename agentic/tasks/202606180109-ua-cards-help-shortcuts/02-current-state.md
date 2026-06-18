# 02 现状分析

## 文档信息

- Task ID: 202606180109-ua-cards-help-shortcuts
- 需求标题: Cards 帮助与快捷键面板
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

- 快捷键 hook：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsKeyboardShortcuts.ts`
- onboarding：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsOnboardingOverlay.tsx`
- Header 帮助按钮：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`
- 主视图接线：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 文案：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`

## 2. 当前调用链

1. `CardsGraphView` 从 `useCardsOnboarding` 获取 `openOnboarding`。
2. `CardsHeader` 的问号按钮调用 `onOpenHelp`，实际传入的是 `openOnboarding`。
3. `useCardsKeyboardShortcuts` 的 `?` 键也调用 `openOnboarding`。
4. 因此帮助入口和首次导览入口没有区分。

## 3. 现有问题

- Help 入口语义不准确，打开的是 onboarding。
- 用户无法随时查看快捷键和功能说明。
- 快捷键 hook 不判断输入焦点，理论上用户在输入框输入 `?` 也会触发 overlay。

## 4. 上下游影响

- 上游：已有 locale 和 onboarding 内容可以复用部分术语。
- 下游：真实浏览器需验证 Help overlay、Escape 关闭和 onboarding 启动。

## 5. 已知约束

- 现有 onboarding 首次展示逻辑由 `localStorage` 控制，本轮不改。
- 当前真实快捷键主要是 `Esc` 与 `?`，不应虚构未实现快捷键。
