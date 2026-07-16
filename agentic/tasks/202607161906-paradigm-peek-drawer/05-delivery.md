# 05 交付

- **task-id**：202607161906-paradigm-peek-drawer
- **需求**：范式呈现推翻重来——①点击不许跳页，一律原地浮窗「招之即来呼之即去」；②实例↔范式双向关联可见可浏览。

## 改动清单

- **新增全局速览抽屉** `ParadigmPeekDrawer.tsx`：ParadigmPeekProvider（挂 providers.tsx）+ useParadigmPeek + 右侧 600px 滑入面板。头部徽章行/摘要，正文范式 markdown，绑定实例列表（图标+标题+悬停跳转），footer 融合/导出 Markdown/编辑（owner 判定 `user.id === owner_id`）。`?paradigm=` URL 同步（replaceState），深链还原，ESC/X/背板关闭，body 滚动锁，z-[70] 盖过 Dialog。
- **跳转链归零**：ParadigmSpaceCard 标题、ParadigmShelfCard 整卡、SoulStrip chip、ResolvedReferencesIndicator（composer 引用下拉）四类入口全部改 `openParadigm`；SoulStrip 内联展开面板（章节导航+查看详情+面板内动作）整删 −335 行。
- **实例侧补挂**：DiagramDetailDrawer（图列表详情 Dialog）与 DocPreviewRail（文章列表预览栏）插 compact SoulStrip——加上既有四处共六个实例面都有「绑定范式 chips → 原地抽屉」。
- **详情页降级为 owner 编辑工作台**：删面包屑；actions 区（编辑/冻结/导出）加 owner 门禁（关闭登记遗留 ③ 的前端对等）。
- i18n `paradigms.peek.*` 新增，SoulStrip 孤儿键清理（en/zh 同步）。
- 测试：新增抽屉测试（打开/URL/绑定列表/owner 门禁/关闭）与 ShelfCard 测试，更新 4 个受影响旧测试（含嵌套 Dialog 层叠回归）。

## 验证结论

gate 全绿（729 测试）；真实栈走查：原地打开/三关闭/深链/双向穿梭闭环/owner 正反例/列表层 chips 全过，console error 0。详见 04-verification.md。

## 分工复盘

codex 按 03-design.md 实施，红线零违例；ResolvedReferencesIndicator 属超出清单的合理收编（validated 后放行）。验收四处红全为脚本自身缺陷，实现零缺陷返工。

## 回滚

纯前端单 commit，`git revert` 即回滚。
