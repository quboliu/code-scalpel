# 04 部署与验证

## 构建 / 静态检查

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `npx tsc --noEmit` | exit 0 |
| 既有单测 | `npx vitest run tag-color.test.ts` | 17 passed（coverGradient 函数未动，保持绿） |
| 生产构建（门禁） | `docker compose build frontend`（内含 `next build`） | Built，exit 0（编译 + Next lint 门禁通过） |

> 仓库未配置独立 eslint（`next lint` 走交互式初始化），编译期校验以 `next build` 为准，已通过。

## 部署

`docker compose -f deployments/docker-compose.yml up -d frontend` —— 重建并重启 `codescalpel-frontend`（主栈，沿用原 NEXT_PUBLIC 配置，无 build-arg 漂移风险）。

## 症状级验证（frontend-verify，真实 live :3000）

| 视图 | 手段 | 结论 |
| --- | --- | --- |
| 文章视图 | `verify.cjs shot /doc-collections` → `/tmp/doc-collections-after.png` | 全卡纯白；emoji 收进左上中性圆角图标块、与标题同排；**无彩虹色条**；console error=0 |
| 模板视图 | 点 Templates Tab 后截图 → `/tmp/doc-collections-templates-after.png` | 两张范式卡：`Layers3` 中性灰图标块清晰可见（**非白底白图标**）；标题 + system 徽标 + 版本/绑定页脚完整；无色条 |
| 全页量化 | `evaluate` 统计 `[style*="linear-gradient"]` | **INLINE_GRADIENT_BANDS = 0**（两 Tab 均为 0），证明 hash 彩虹封面已彻底移除 |
| 控制台 | 各次截图 | CONSOLE_ERRORS = 0 |

## 改前对照

`/tmp/doc-collections-before.png`：每卡顶 88px hash 渐变色条并排成「彩虹」。改后对照 `/tmp/doc-collections-after.png` 已消除。

## 功能等价核对（不丢功能）

- 文档图标/emoji：保留（移入中性图标块）。
- 置顶指示：从色条上的悬浮圆徽标 → 图标块左上角小角标，仍可一眼分辨（功能等价）。
- 右上菜单（打开/发布/置顶/归档/删除）：保留；标题行加 `pr-7` 让位，不与菜单按钮重叠。
- 标签点击、范式控制、hover markdown 预览、metadata 页脚：均未改动。
- 列表视图、Diagrams 页、`coverGradient` 函数与其单测：未触碰。
