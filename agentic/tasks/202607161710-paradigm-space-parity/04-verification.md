# 04 验证（Claude 独立验收）

- **task-id**：202607161710-paradigm-space-parity
- **分工**：codex 实施（自查账本 commands.md），Claude 按本文档独立验收。

## 一、红线独立核查（静态）

| 项 | 手段 | 结果 |
| --- | --- | --- |
| 删除键零残留 | `grep -rn "shelf.selectionMode\|space.subtitle\|space.statLinks" src messages` | ✅ 零命中 |
| 面包屑零残留 | `grep "My Assets" space-page.tsx` | ✅ 零命中 |
| 保护组件零 diff | `git diff --name-only` 比对 ParadigmViewTitle/ParadigmSpaceCard/ParadigmOriginFilter/FilterRail/openapi | ✅ 全部未触碰 |
| 实例页/货架页只动 toggle 行 | 逐文件 diff review | ✅ codesets 1 行、doc 2 行、diagram 2 行、货架 1 行 |
| queryKey 形状保留 | space-page.tsx:45 | ✅ `['paradigms','shelf',kind,'all']` |
| hook 谓词逻辑 | 通读 use-paradigm-space-filters.ts | ✅ 节内 OR/节间 AND、计数按全量、引擎节仅 diagram 且 ≥2 引擎、三排序、clearAll 归零 |
| 越界点定性 | manifest.ts diff | ✅ 仅一行注释术语对齐（「My Assets 货架」→「资产货架」），零功能 diff，放行 |

## 二、门禁

`npm run gate`：exit 0（lint + typecheck + OpenAPI drift + 721 测试 + build；ST smoke 不涉 studio 路径跳过）。

## 三、部署 + 浏览器验收（真实栈 :8000，真实登录）

verify-space-parity.cjs 最终一轮全绿，核心是**几何断言**（用户「无割裂」要求的像素级证明）：

- **布局对齐**：/codesets 与 /paradigms/codeset 左栏 boundingBox `x=126, w=294` **完全相同**；标题 h1 `y=93` **完全相同**（容差 2px/6px，实测 0 差）。
- 面包屑（My Assets）可见文本零出现；hero 副标题零出现。
- 筛选栏五节（出身/可见性/绑定实例/打磨/版本）en + zh 双语言齐全，带计数与出身色点。
- 筛选真实生效：document 空间页点「Unlinked」→ 卡片 86 → 2，「Clear (1)」出现。
- 动词纠偏：实例页 Distill/提炼、空间页与货架页 Fuse/融合，旧「Select paradigms/选择范式/圈选」零出现。
- 排序三项（最近更新/绑定最多/标题）与搜索框在位。
- CONSOLE_ERRORS: 0；截图 p1–p5 目测通过。

## 四、验收过程修正（脚本侧 3 处，实现零缺陷）

1. 「My Assets」误报：Next.js flight `<script>` 里的 i18n 序列化全集被 `textContent` 算进 body，改 `innerText`（只算可见渲染文本）后消除——实现本身无面包屑。
2. 筛选点击撞卡片徽章：页面每张卡都有「System」出身徽章，`clickText` 首匹配错点；改为 rail 作用域内定位按钮，且改点「Unlinked」（该数据全量 System，点 System 无区分度）。
3. 清除文案正则：`clearN` 实际值是「Clear ({count})」带括号，正则对齐。
