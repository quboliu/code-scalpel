# 05 交付

- **task-id**：202607161322-paradigm-entry-title-switch
- **需求**：废除右侧独立「文档｜✦范式」翻转开关（新造令牌），把范式入口融进现有标题位：「文章 119 ｜ 范式 86」两段互为切换，无 ✦，三类资产（文章/代码集/图谱集）与范式空间页四面统一。

## 改动清单

- 新增 `src/components/paradigms/ParadigmViewTitle.tsx`：共享标题位切换组件。active 侧 = 页面唯一 h1；非 active 侧 = 同字号同字重灰色 Link（hover 变深）；竖分隔线 `h-4 w-px`；计数 `text-sm tabular-nums text-gray-400`。范式计数组件内自拉（`paradigms.list({target_kind})` 取 total）；实例计数列表页传现成值、空间页自拉最轻端点。
- 四处挂载替换：doc-toolbar / codeset-toolbar / DiagramSetsToolbar / space-page（空间页同时删 26px 大标题行与右上旧 Flip，统计条去掉与标题计数重复的「N 个范式」项）。
- 整删 `ParadigmSpaceFlip.tsx` + barrel 导出 + 四处旧引用 + i18n `paradigms.space.flipAria`（en/zh）。
- 新增 i18n `paradigms.instanceLabel.{codeset,document,diagram}`（验收修正：保证镜像两侧同名，文章≠文档）。
- 新增 `src/__tests__/components/paradigm-view-title.test.tsx`（唯一 h1 / 镜像 href / 计数渲染 / 无 ✦ 钉子）；codesets 集成测试补 paradigms.list mock。
- 顺手根治存量 gate flake：`composer-browse-modal.test.tsx` 长度断言入 `waitFor`（独立成因，见 04）。

## 验证结论

check/gate 全绿（710 测试），部署后四页真实浏览器走查全过、互切闭环、console error 0。详见 04-verification.md。

## 分工复盘

codex 按 03-design.md 像素级实施，红线零违例、自查账本完整（commands.md #1–28）；Claude 验收发现并修正 1 处**设计侧**缺口（空间页镜像文案）。

## 回滚

纯前端两 commit，`git revert` 即回滚。
