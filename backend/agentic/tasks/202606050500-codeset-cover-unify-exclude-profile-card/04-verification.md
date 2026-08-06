# 04 部署与验证

## 构建

- `npx tsc --noEmit`：exit 0。
- `docker compose build frontend`（含 next build 门禁）：Built，exit 0。
- `docker compose up -d frontend`：重启前端，就绪。

## 症状级验证（frontend-verify，live `/doc-collections`，1440px）

量化（`/tmp/doccol-cover-after.png`）：

| 指标 | 值 | 结论 |
| --- | --- | --- |
| `profileCardVisible`（标题为 profile-card.md/.en.md 的卡） | **0** | profile-card 中英都不入库 ✓ |
| `letterCovers`（单字母封面，如「p」） | **0** | 无首字母封面 ✓ |
| `docCovers`（封面=📄 的卡） | **11**（=全部卡） | 所有文章封面统一 📄，与内置文章卡一模一样 ✓ |
| 来源 facet | Built-in **10** / From codeset **1** | 已接入画像卡隐藏(Built-in 14→10)；非 profile-card 的 codeset 文章仍加载(From codeset 1) ✓ |
| CONSOLE_ERRORS | 0 | ✓ |

## 结论

两点需求均达成：① 所有 codeset 文章封面与内置文章卡（截图圈 "2"）一致（📄）；② profile-card.md/.en.md（含已接入的）不再出现在 Document Library，其他 codeset markdown 文章正常加载。
