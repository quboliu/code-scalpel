# 02 现状分析（前端）：旧图范式引用面清单

- **task-id**：202607160307-diagram-paradigm-consolidation（跨仓，后端同名目录为主文档）
- 取证：生产库直查（旧系统 0 模板 / 0 绑定 / 0 上架；统一范式 407 diagram 范式全覆盖）+ Explore 全仓引用面穷举。

## 一、可整删

1. **`src/components/diagram-paradigm/` 整目录**（12 文件 ~1770 行）：DiagramParadigmWorkspace / Gallery / Card / Workbench(+Header/Skeleton) / DistillRail / SourceDiagramPickerDialog / BorrowParadigmDialog / ParadigmBindingStatus / EngineBadge / diagramParadigmUtils。目录外仅三个挂载点。
2. **API 客户端**：`domains/diagramParadigms.ts`（73 行）、`domains/diagramParadigmBinding.ts`（26 行）、`types/diagram-paradigms.ts`（99 行；其 L7 是手写代码引用 gen schema 的唯一位置）。
3. **i18n**：顶层 `reference.*` 块（zh/en L2052-2084，binding 13 键 + borrow 16 键 + 2 死键；注意与 `composer.reference.*` 不同块）；`composer.kind.diagram_paradigm`；`market.assets.kind/type.diagram_paradigm`（六语言）。

## 二、挂载点与联动改动

| 位置 | 处置 |
| --- | --- |
| `modules/diagram-sets/pages/list-page.tsx:26,187,190` 图范式 Tab | 删 Tabs 壳收敛单视图（见 03） |
| `modules/diagram-sets/pages/detail-page.tsx:28,312` ParadigmBindingStatus | 删（同页 ParadigmSoulStrip 为新系统，保留） |
| `app/(dashboard)/market/page.tsx:7,145-153` BorrowParadigmDialog | 随 borrow 通道整链拆 |
| `lib/api/index.ts:40-41,68-69`、`lib/api/types/index.ts:25` | barrel 摘除 |
| `lib/api/domains/composer.ts:2,74-90` candidatesDiagramParadigm | 删（直打旧路由，否则 404） |

## 三、Market borrow 通道（必须整链拆，不能只删成员）

`runtime-types.ts:49-56` 的 `MarketBorrowTarget` union 唯一成员就是 `diagram-paradigm`，删成员 = 空 union 编不过。整链：`modules/diagram-sets/manifest.ts:39-52`（assetType 注册）+ `runtime.ts:56-74`（fork/borrow 行为）+ `use-market-assets.ts:63,67,96,236,280,284`（borrowTarget/handleBorrow 管线）+ `MarketQuickLook.tsx:87,119` + `types/market.ts:4`（kind union 字面量）+ runtime-types 的 borrow 字段。

## 四、Composer `@图范式` kind（同批删）

`composer/types.ts:30`（LegacyReferenceKind 成员）、`candidateCatalog.ts:87-100,213-219,382-383`、`composer/index.ts:39`、`referencePresentation.tsx:25,40,99`、`cody/codyRegistry.tsx:6,20,42,89-95`、`draw/drawRegistry.tsx:7,16,31,65-70`、`use-cody-composer-bridge.ts:63`、`studio/AiPanel.tsx:189`、`CodesetChatSidebar.tsx:295`、`cody/message-metadata.tsx:29,90`（string map + default 兜底，存量会话 chip 退化为默认灰，不崩）。

## 五、测试与 ST

- 删/改：`composer-candidate-catalog.test.ts`（旧候选用例）、`market-quicklook-actions.test.tsx`（fixture 换 kind、borrow 断言随通道删）、`platform/modules.test.ts:188,242`（期望值更新）、`composer-reference-presentation.test.tsx:85`、`e2e/commercial-smoke.spec.ts:6,127-165`（旧 Market affordance 用例）。
- **保留**：`paradigmReferences.test.ts`（统一系统）、`e2e/studio-st/`（COVERAGE P-REF-1 是统一系统 paradigm_references，studio-st 无旧系统用例）。

## 六、误删红线（grep 假阳性保护名单）

`app/(dashboard)/paradigms/diagram/page.tsx`（导出名 `DiagramParadigmSpace`，是统一空间页！）、`components/paradigms/*` 全部、`modules/paradigms/*`、`lib/api/domains/paradigms.ts`、composer 的 `paradigm`/`asset`/`writing_paradigm` 参照链（writing_paradigm 是第三批的写作范式，本批不动）、list-page 圈选提取范式流、`articles.*`/`composer.paradigmPicker.*` i18n。

## 七、顺序与门禁约束

1. 先删前端手写引用（含 types/diagram-paradigms.ts 的 gen 引用）→ 与后端同步改 openapi.yaml → `npm run gen:api`，否则 typecheck / OpenAPI drift 二选一必红。
2. 改动触及 `src/components/composer` → `npm run gate` 条件触发 ST smoke（真实栈 fail-closed），部署顺序：先后端部署（新注入路径）再跑前端门禁。
3. 孤儿组件 `doc-collection/ParadigmWorkspace` 全家（零挂载）本批顺手删。
