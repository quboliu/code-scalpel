# 05 交付总结与闭环 —— 双向绑定浏览器实测 + 清死代码 + 补单测

- task-id: `202606052200-binding-browser-verify-deadcode-tests`
- 级别：A（验收 + 死代码清理 + 单测；含小幅前端重构 langColor 抽 lib）
- 触发来源：用户选定「双向绑定浏览器实测 + 清死代码」三件。

## 1. 双向绑定浏览器症状级实测（之前只验了 API）

在真实 doc-detail Monaco 编辑器走完整闭环：
- lazy-open 一个非 profile-card 的 codeset 文件（`发布验证.md`）→ `/doc-collections/{id}`。
- 点「编辑」进入 Monaco（CDN 加载约 15-18s，harness 内需轮询等待，非产品问题）。
- 在编辑器键入标记文本（确认标记已出现在编辑器 `.view-lines`）。
- autosave（debounce 1.5s）→ `api.documents.update({markdown})` → 后端回写。
- **结果**：codeset 原文件 space `version_no` **4→5**、内容含标记 **MATCH** → **PASS**。
- 即「在统一文档库编辑器改文档 → codeset 原文件实时同步」浏览器级验证通过。

> 备注：Monaco 经默认 CDN（jsdelivr）加载，harness chromium 可达但较慢（~18s）；早期未通过仅因等待不足，已用轮询解决。

## 2. 退役死代码 coverGradient

- 全仓确认 `coverGradient` / `CoverGradient` 仅自身定义 + 单测引用（卡片去彩虹后零调用）。
- 删 `lib/tag-color.ts` 的 `coverGradient` 函数 + `CoverGradient` 类型（保留仍被 tagColor 用的 fnv1a/hashToHueIndex/hueFromIndex/PALETTE_SIZE）。
- 删 `tag-color.test.ts` 的 coverGradient import + describe 块。

## 3. 补前端单测

- 抽 codesets 内联 `langColor`/`LANG_COLORS` 到 `lib/lang-color.ts`（纯函数，单一真相源），codesets 页改 import。
- 新增 `__tests__/codesets/lang-color.test.ts`：已知语言→linguist 色、大小写无关、cpp/c++ 同档、未知/空回退中性灰、调色板均合法 hex。

## 验收

- ✅ 浏览器实测双向绑定 PASS（space 4→5 + 标记 MATCH）。
- ✅ coverGradient 全仓移除，无残留引用。
- ✅ tsc 0 错；vitest 20 passed（lang-color 5 + tag-color 15）；next build 通过。
- ✅ frontend-verify：codesets 语言色点正常、doc-collections 无回归、console error=0。

## 状态

已闭环。
