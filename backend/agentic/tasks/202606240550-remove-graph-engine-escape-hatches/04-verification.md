# 04 验证说明

## 文档信息

- Task ID: 202606240550-remove-graph-engine-escape-hatches
- 需求标题: 删除 graph `_legacy` / `_v2` 逃生口
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 R2 删除切片：

- 旧 `_legacy` / `_v2` graph 页面目录已删除。
- graph dispatcher 不再支持 `engine=rf/g6` 分支。
- KG graph 基础 Module 搬迁后测试仍通过。
- 文档改为当前 MapLibre + UA Cards interface。
- 真实浏览器验证默认 graph、`view=cards` 和旧 engine query 行为。

不覆盖后端 graph API、Neo4j 查询正确性、MapLibre layout 产物质量、Cards 内部 UI 投影质量和依赖漏洞修复。

## 2. 静态检查

| 验证项 | 命令/方式 | 结果 |
| --- | --- | --- |
| 旧目录删除 | `test ! -e .../_legacy && test ! -e .../_v2` | 通过 |
| 活源码旧引用 | `rg -n "graph/_legacy\|graph/_v2\|engine=g6\|engine=rf..." web/app/src` | 通过，无输出 |
| route drift | `bash scripts/check-routes-drift.sh` | 通过，`code routes: 50`、`doc routes alive: 50`、`mismatch: 0` |
| whitespace | `git diff --check` | 通过，无输出 |

说明：文档中仍保留少量“旧 engine 已退役”的说明，以及历史 review / task 中的旧路径记录。这些不是活源码引用。

## 3. 单测

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| KG graph 基础 Module | `npm run test -- src/__tests__/lib/graph-types.test.ts src/__tests__/lib/world-layout.test.ts src/__tests__/lib/lod-policy.test.ts` | 通过，3 个测试文件、39 个断言 |

该验证覆盖搬迁后的：

- `@/lib/kg-graph/types`
- `@/lib/kg-graph/worldLayout`
- `@/lib/kg-graph/lodPolicy`
- `@/lib/kg-graph/zoomLevels`

## 4. 前端构建检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| lint | `npm run lint` | 通过，退出码 0 |
| build | `npm run build` | 通过，退出码 0 |

`lint` 和 `build` 仍输出既有 warning，主要是 `react-hooks/exhaustive-deps`、`jsx-a11y/role-has-required-aria-props` 和 `@next/next/no-img-element`。这些 warning 已存在于非本切片模块中，本任务不处理。

`next build` route 输出显示 `/codesets/[id]/graph` 仍存在，且不再拉旧 `_legacy` / `_v2` dynamic import。

## 5. 浏览器症状验证

使用 `frontend-verify` puppeteer harness，本地启动 build 后的 frontend server：

- 前端基址：`http://127.0.0.1:3310`
- API：本机 `localhost:8080`
- 验证 codeset：`971fb8c1-fad7-4a8a-b181-33132db7f064`
- 截图：`/tmp/code-scalpel-r2-old-g6-ignored.png`

验证结果：

| 路径 | HTTP | 视图切换控件 | Map pressed | Cards pressed | 判定 |
| --- | ---: | --- | --- | --- | --- |
| `/codesets/<id>/graph` | 200 | 有 | 是 | 否 | 默认 map 通过 |
| `/codesets/<id>/graph?view=cards` | 200 | 有 | 否 | 是 | Cards 通过 |
| `/codesets/<id>/graph?engine=g6` | 200 | 有 | 是 | 否 | 旧 engine 被忽略，回到 map |
| `/codesets/<id>/graph?engine=rf` | 200 | 有 | 是 | 否 | 旧 engine 被忽略，回到 map |

`CONSOLE_ERRORS: 0`。

截图显示旧 `engine=g6` 路径落到 MapLibre 容器和正式视图切换控件，没有进入旧 G6 UI。

## 6. 未验证项与残余风险

- 未验证 MapLibre layout 数据质量；截图里地图仍可能处于 loading，这属于后端 layout 产物状态，不属于 dispatcher 删除行为。
- 未验证 Cards 所有交互；本任务只验证 route 分派和页面可加载。
- 旧 `engine` query 不返回 404，而是被忽略并落到默认 map；这是本次设计选择。

## 7. 验证结论

验证通过。旧 graph engine 逃生口已从外部 interface 和代码实现中删除，正式 graph route 只保留 `view=map|cards`。
