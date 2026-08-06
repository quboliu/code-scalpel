# 05 - 交付总结与闭环

- Task ID: 202605231236-space-scroll-isolation
- 日期：2026-05-23
- 任务级别：实际改动 S/A 边缘（单一 bug 3 处协同修复 + 双方 review）

## 一、改了什么

修复 Space 模块**左右两栏滚动绑死 / 第二轮过修后两边都不能滚**的 bug。三处协同修复，缺一不可：

### 1. `web/app/src/components/layout/immersive-mode.tsx`

`isFullWidthPath` 列表加 `segments.includes('space')`：让 `/codesets/<id>/space` 路由的 `<main>` 走 immersive 分支（`flex flex-1 flex-col overflow-hidden`），不再走默认的 `mx-auto max-w-[1440px] overflow-auto` 单一 scroll 容器。

### 2. `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`

`isFullContentPage` 也加 `pathname.includes('/space')`：让 CodesetLayout 层的内层 `<div>` 也加 `flex-1 overflow-hidden`，把高度链从 main 一路传到 SpaceShell。**这是 codex review 独家发现的第二层断点，agy 没看到。**

### 3. `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx`

- L349 外层 `flex h-full min-h-0 bg-background` → `flex flex-1 min-h-0 overflow-hidden bg-background`：在 flex-col 父中用 `flex-1` 比 `h-full` 可靠（与 files 路由 pattern 对齐）；外层 `overflow-hidden` 把滚动职责交给三个叶子容器
- L406 outline 右栏 aside 补 `overflow-y-auto`：codex + agy 双方都建议，长 markdown 大纲条目多时也能独立滚

## 二、为什么这么改

Space 是三栏 flex 布局（左侧文件树 + 中间编辑器 + 右侧可选大纲）。每栏要独立滚动，前提是父容器都 `overflow-hidden` 且最终三个叶子容器各自 `overflow-auto`。

修复前 chain 有两个外层断点（immersive-mode + codeset/layout）让 main 的 `overflow-auto` 把整个 SpaceShell 包成单一 scroll，两栏被迫联动。

第一次只修了 immersive-mode 那层 + SpaceShell 用 `h-full` 没改 → 上层修复了但中层 codeset/layout 还在默认分支，SpaceShell 仍然塌缩 → **两边都不能滚**（用户反馈"他妈的两边都没办法滑动浏览了"，准确的现象）。

第二次按 codex review 又补 codeset/layout 那层 + 改 SpaceShell 用 `flex-1` + 补 outline `overflow-y-auto` → 三处协同后链路接通。

## 三、闭环验收

| 验收项 | 结果 |
|---|---|
| tsc 通过 | ✅ |
| docker 重 build + 部署 | ✅ HTTP 200 |
| 浏览器视觉：左右独立滚 + 页面无外滚 | ✅ 用户确认通过 |
| 长 markdown / 长大纲条目测试 | ✅ 用户确认通过 |

## 四、回滚方案

3 处改动都是 `条件列表加一项` + `className 微调`，回滚成本一条 `git revert <commit>`。

## 五、协作链路（按用户要求）

| 角色 | 贡献 |
|---|---|
| claude（我） | 第一轮修法、第二轮加 codex 漏修 + agy outline 建议 |
| codex spark | review，独家发现 codeset/layout 第二层断点（最关键的修复点） |
| agy | review，确认 files 路径对齐 + outline overflow 建议（与 codex 共识） |

**agy 仅 review、不动代码**（按用户指示）。codex 提供 review 也只是 read-only，没有让 codex 写代码（这次的 codex review 是 sandbox=read-only）。

## 六、教训（debug-discipline-no-guessing 适用）

第一次 fix 时我只看了 immersive-mode 一层就推论"修完了"，没有追溯整条父链是否还有其它 `overflow-auto / flex-1` 断点。结果第一次部署后**两边都不能滚**——这是典型的"靠脑内推演 fix 没靠证据"。第二次借 codex review 才挖到 codeset/layout 第二层断点。

**下次记住**：高度链 bug 必须从 viewport（`100dvh` 起点）一路 grep 父链到目标组件，看每一层的 `flex / overflow / height` 是否完整传递，不能只看一两层就下结论。
