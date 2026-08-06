# 第一阶段：只盘点页面，禁止开始 UI/UX 评审正文

你是 Kimi Code，必须使用当前指定的 `kimi-code/k3` 模型。工作目录是正式前端 `code-scalpel`。请先完整读取仓库根 `CLAUDE.md`，并遵守上级工作区约定：只读取本前端仓库，不读取实验室、归档、设计参照或其他项目；不要启动/停止任何服务，尤其不要碰 `:3000`；不要修改任何文件。

我们要为正式前端做“所有页面、零遗漏”的 UI/UX 升级评审，但现在处于**页面共识门**。你本轮只能独立盘点页面，禁止开始评审、禁止创建最终文档。完成盘点后停下来等 Codex 对账确认。

页面口径：

1. 一个用户可导航的 Next.js URL pattern 计一个页面模板；动态参数路由按模板计，不按数据实例展开。
2. `src/app/api/**/route.ts` 不计页面；route group 不进入 URL。
3. redirect-only route 仍计一个路由表面，并标注 redirect。
4. `not-found.tsx`、全局 error/loading 等特殊 UX 表面单列，明确“是否进入普通页面数”。
5. 页面入口可能委托 `src/modules/**/pages` 或 `_components`，必须追到真实渲染目标。
6. 不得只依赖文档或旧 build 输出；权威证据是当前源码、实际 route 文件和其运行语义。
7. 物理入口必须用当前仓库的 `rg --files src/app -g 'page.tsx' | sort` 与 `wc -l` 交叉计算；最终表格行数必须与计数完全相等，禁止手工口算后出现“声称数量”和“实际列举数量”不一致。
8. 同时检查 `next.config.js` 的 redirects/rewrites，以及只有 layout、没有 page 的目录。它们若不渲染独立 UI，不并入普通页面数，但要单列为“兼容导航规则/外部重写表面”，说明排除理由。

请输出：

- 你的精确定义与排除项。
- A：物理 `src/app/**/page.tsx` 数量。
- B：归一化后用户可导航 UI route template 数量。
- C：其中 redirect-only 数量。
- D：特殊 UX 表面数量与清单（不并入 B，除非你给出充分理由）。
- E：兼容导航规则/外部重写表面数量与清单（不并入 B）。
- 按稳定编号列出 B 的**完整逐项表格**：编号、URL pattern、入口文件、真实渲染组件/行为、分类（完整 UI / redirect / 其他）、证据备注。
- 另列 D 的逐项表格。
- 另列 E 的逐项表格。
- 说明你如何检查重复、遗漏、route group、动态参数和委托渲染。

最后必须明确写：`我尚未开始 UI/UX 评审，等待 Codex 对账确认页面共识。`
