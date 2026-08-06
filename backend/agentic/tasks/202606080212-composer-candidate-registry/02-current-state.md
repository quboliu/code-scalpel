# 02 现状分析：Composer Candidate Registry 深化

## 当前实现位置

- 共享 Composer 类型与候选 hook：
  - `web/app/src/components/composer/types.ts`
  - `web/app/src/components/composer/useCandidates.ts`
  - `web/app/src/components/composer/BrowseModal.tsx`
  - `web/app/src/components/composer/MentionPopover.tsx`
- 四个 surface registry：
  - `web/app/src/components/cody/codyRegistry.tsx`
  - `web/app/src/components/doc-workbench/docRegistry.tsx`
  - `web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/agent/codeRegistry.tsx`
- 候选 API wrapper：
  - `web/app/src/lib/api.ts` 的 `api.composer.candidates*`
  - `api.space.listMyFiles`

## 关键路径

1. surface 调用 `build*Registry(...)`，返回 `ComposerRegistry`。
2. `Composer` 把 `registry.referenceKinds` 传给 `useCandidates`。
3. `useCandidates` 对每个 `ReferenceKindConfig.fetch` fan-out 请求并 round-robin 合并结果。
4. `MentionPopover` / `BrowseModal` 根据 kind、label、icon 与 `CandidateItem.meta` 渲染候选。
5. 用户确认后，`Composer` 只输出结构化 `ComposerReference {kind,id,label}`。

## 已知重复与摩擦

- `codeset` 候选映射在 Cody / Doc / Draw / Code Agent 四处重复。
- `diagram_set` 候选映射在四处重复，Cody 额外写了一份 mine + builtin 合并去重逻辑。
- `writing_paradigm` 候选映射在 Cody / Doc 两处重复，并都要记住 id 是 template version id。
- `diagram_paradigm` 候选映射在 Cody / Draw 两处重复。
- Code Agent 的 `symbol` / `file` 候选映射写在 surface registry 内，使 registry 同时承担「表面允许哪些 kind」和「如何把 endpoint payload 归一」两种职责。
- Cody 的 `fetchReferenceLabel` 自己再次请求候选端点并手写查名逻辑，容易与候选菜单规则 drift。

## 调用链影响

- 共享 `Composer` 本身已经较深：trigger、IME、popover、command chip、reference tray 都在一个 Module 内。
- 当前浅层主要在 surface registry：接口暴露为 `ReferenceKindConfig.fetch`，但 Implementation 几乎和 endpoint payload 一样复杂，删除后复杂度会散落回四个 surface。
- 更深的 Module 应把“资产候选如何转为 `CandidateItem`”集中起来，让表面 registry 只声明能力组合。

## 上下游约束

- 上游：`api.composer` 已固定 scope=mine；`candidatesDiagramSet` 支持 `scope` 与 `source_kind`，Cody 用它拉平台 builtin 图集。
- 下游：`MentionPopover`、`BrowseModal` 与 `ReferenceTray` 依赖 `ReferenceKindConfig` 不变；本轮不改该公共接口。
- 后端：Composer Context Resolution 已在 `pkg/composerctx`；本轮前端改动不能要求后端同步改。

## 结论

适合新增 `composer/candidateCatalog` 一类共享 Module，集中 fetcher 与 label lookup；surface registry 继续负责 kind 组合、图标、标签和命令。这样能提升 locality，又不会扩大到 API / 权限 / UI 交互。
