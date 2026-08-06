# 02 现状 + 03 设计（合并，A 级精简）

## 现状

- hero 左栏（`page.tsx` 原 L65-95）：kicker 徽章 → `<h1>{t('home.heroTitle')}</h1>` →
  `<p>{t('home.description')}</p>` → CTA 按钮 → stats。右栏为产品预览 mockup 卡。
- 文案在 `src/lib/i18n.tsx`：en L301-303 / zh L1191-1193（kicker / heroTitle / description）。
- 字体经 `@fontsource` 在 `layout.tsx` 引入；`tailwind.config.js` 定义 font 栈。项目原无花体字体。
- 金标资产 `public/brand-wordmark.png`（920×684 透明金标）。

## 设计（用户已选：两栏布局 + Cormorant Italic）

1. 引入 `@fontsource/cormorant`（500/600 italic）。`globals.css` 加 `.font-slogan`
   （Cormorant italic 600，serif 回退）。
2. hero 左栏改造：
   - 大金标 `<img src="/brand-wordmark.png" className="h-20 sm:h-24">`
   - 花体 slogan `<p class="font-slogan ...金色渐变 bg-clip-text... text-6xl sm:text-7xl">Code Scalpel</p>`
   - 一句话价值主张 `<p>{t('home.description')}</p>`（复用 description 键，重写文案）
   - 移除 kicker 徽章 + 原 h1（`home.heroTitle` 键保留但不再引用，零风险）
   - CTA 按钮、stats 原样保留
3. i18n 重写 `home.description`：
   - zh：`AI 时代，秒级解剖任意代码库——让人类的理解速度，最大限度 cover 住 Agent 生成代码的速度。`
   - en：`In the age of AI, dissect any codebase in seconds — so human understanding can keep pace with the speed of agent-generated code.`

## 兼容性 / 回滚

- 纯前端视觉；回滚 = 还原 page.tsx 左栏 + i18n + 去 font import + 去 .font-slogan + 卸载依赖。
