# 02 现状分析：Kimi K3 全页面 UI/UX 升级评审

- **task-id**：202607190854-all-pages-uiux-review-kimi

## 已知架构

- Next.js App Router，页面入口位于 `src/app/**/page.tsx`，route group 不进入 URL。
- 页面实现可能下沉至 `src/modules/**/pages/` 或页面级 `_components`，盘点时必须追到真实渲染目标。
- API route、layout 与普通组件不计入“页面模板”，但 404、redirect-only 与全局状态需要单列。

## 页面共识（已冻结）

- A：41 个物理 `src/app/**/page.tsx`。
- B：41 个归一化可导航 route template，其中 38 个完整 UI、3 个 redirect-only。
- C：redirect-only 为 `/codesets/new`、`/skills`、`/tack/workflows`。
- D：5 个特殊 UX 表面：全局 404、global error、dashboard error、codeset loading、graph loading。
- E：11 条兼容导航/外部重写规则，不并入页面数；`/templates* → /doc-templates*` 的目标当前不存在。
- 9 个 module manifest；9 个委托 route template 复用 7 个 `src/modules/**/pages` 目标文件。
- 7 个 API route（auth 5 + cs 1 + draw/render 1）明确排除。

以上由 Codex 与 Kimi 独立盘点、两轮算术对账后冻结，后续文档必须逐项覆盖 B 的 41 页与 D 的 5 个表面。
