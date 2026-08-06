# 交付总结

本次对照 UA 原生 `WarningBanner` 与本地 `CardsWarningBanner`。

结论：当前 Cards 实现已覆盖 UA WarningBanner 的核心交互与展示逻辑，暂不需要代码改造。

关键发现：

- UA 原生按 `fatal`、`dropped`、`auto-corrected` 分组，并 fatal 优先；本地实现同样通过 `ISSUE_ORDER` 排序并按三类分组展示。
- UA 原生支持 collapsed summary、expanded details、copy issues；本地实现同样支持 `aria-expanded` 切换、详情列表和复制按钮。
- UA 原生 fatal 使用红色、非 fatal 使用 amber；本地实现通过 `warningBannerFatal` / `warningBannerWarn` 区分。
- 本地实现已经做了中英文 locale，对接 Code Scalpel 的图谱构建语义，比直接照搬 UA 英文文案更适合当前产品。

闭环结论：无需改代码，继续推进其他 UA 对标缺口。
