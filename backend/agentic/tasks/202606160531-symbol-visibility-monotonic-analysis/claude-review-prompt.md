# Claude 审核 Prompt：符号节点显示单调性与分层渲染方案

你现在要审核 Code Scalpel 图谱模块的一项架构改造方案。请站在高级前端地图渲染 / MapLibre / 交互图谱架构评审者的角度，判断该方案是否真正从根上解决问题，是否会引入新的不可接受风险，并给出更好的替代设计或改进建议。

请把你的审核意见输出到：

```text
agentic/tasks/202606160531-symbol-visibility-monotonic-analysis/claude-review.md
```

输出请使用新加坡中文，结构清晰，至少包含：

1. 总体判断：同意 / 部分同意 / 不同意。
2. 你认为当前根因分析是否成立。
3. 你认为 proposed design 是否足够彻底。
4. 潜在副作用与遗漏场景。
5. 更推荐的实现方案，若有。
6. 必须补充的验证用例。
7. 最终建议：可直接实现 / 需要先补设计 / 不建议做。

## 项目与模块背景

仓库：

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
```

当前开发 worktree：

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-graph-file-region-geometry
```

当前分支：

```text
feat/graph-file-region-geometry
```

主要页面：

```text
http://192.168.67.3:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

主要代码路径：

```text
web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts
web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx
pkg/api/graph/map_geojson.go
pkg/api/graph/map_symbol_layout.go
```

## 已有上下文

这个图谱是代码地图：

- package 被渲染为大色块。
- 一个 package 可能散落成多个岛，但每个岛只属于一个 package。
- 文件是 package 色块内的子色块。
- 每个文件内有符号节点：函数、方法、结构体、类、接口、枚举、类型、常量、变量等。
- 符号之间、文件之间有关系路网。
- 点击节点后会高亮一跳关系网络，并在侧边信息框展示解释。

此前已经完成的相关改造：

1. 文件地块几何统一：后端以文件色块区域作为符号布局、文件标签和路径路由的统一几何事实源。
2. 符号布局升级：符号按连接数优先，从文件色块中心向四周扩散。
3. 包级标签遮蔽问题修复：`district-label` 在进入符号 LOD 后退场。
4. 符号边界安全距：符号圆心到最近文件边缘距离需要大于等于 `2.5x`，其中 `x` 是符号圆直径。
5. 当前预览部署在 `3002/8082`，不是主线 `3000/8080`。

## 当前问题

用户关心的是：符号在某个缩放层级出现后，继续放大时是否可能反而消失。

当前结论是：

- 从显式 LOD / filter 角度看，理论上不应该消失。
- 但从 MapLibre symbol collision 角度看，仍然可能消失。

这是因为当前 `symbol` 层同时承载了“符号节点本体”和“符号名称标签”，而且仍然参与 MapLibre 原生碰撞。

当前相关样式逻辑大致如下：

```ts
export function symbolSafetyFilter(): ExpressionSpecification {
    return [
        '>=',
        ['zoom'],
        ['coalesce', ['get', 'minSymbolZoom'], SYMBOL_SAFETY_MIN_ZOOM],
    ] as unknown as ExpressionSpecification
}
```

当前 `symbol` 层大致如下：

```ts
{
    id: 'symbol',
    type: 'symbol',
    source: SOURCE_ID,
    filter: ['all', ['==', ['get', 'kind'], 'symbol'], symbolSafetyFilter()],
    minzoom: zSym,
    layout: {
        'icon-image': kindIconImage(),
        'icon-size': glyphSize(zSym, 0.8, 2.4),
        'icon-anchor': 'center',
        'icon-allow-overlap': false,
        'icon-optional': false,
        'text-field': ['get', 'name'],
        'text-font': [FONT_BOLD],
        'text-size': interpZoom(zSym + 1, 10, zSym + 5, 14),
        'text-anchor': 'top',
        'text-offset': [0, 1.5],
        'text-allow-overlap': false,
        'text-optional': true,
        'text-padding': 1,
        'text-max-width': 10,
        'symbol-sort-key': [
            '*',
            -1,
            [
                '+',
                ['*', ['coalesce', ['get', 'degree'], 0], 100000],
                ['*', ['-', 100000, ['coalesce', ['get', 'layoutRank'], 100000]], 10],
                ['get', 'loc'],
                ['case', ['==', ['get', 'isContainer'], true], 1000, 0],
            ],
        ],
    },
}
```

当前 `district-label` 已经有：

```ts
maxzoom: zSym
```

所以 package 标签在符号 LOD 后退场，不应该再长期遮蔽符号。但 `building-label` 文件标签目前仍然存在，符号之间也仍然彼此碰撞。

## 根因判断

我当前的根因判断是：

1. 过滤条件本身是单调的：`zoom >= zSym` 且 `zoom >= minSymbolZoom`。
2. 但 MapLibre 的 symbol collision placement 不是单调的。
3. 继续放大时，图标尺寸、文字尺寸、碰撞盒、跨层 placement 状态都会变化。
4. 因为当前节点本体和名称文字在同一 `symbol` layer 里，节点本体的可见性被 collision placement 间接控制。
5. 所以会出现用户不能接受的行为：某个符号节点一度出现，继续放大后反而被碰撞系统剔除。

## 用户的产品要求

用户要求的是：

1. 一旦符号节点本体出现，继续放大不应该消失。
2. 不能靠小修小补、调 padding、调 sort key、临时隐藏某个标签层来解决。
3. 要从根上解决。
4. 视觉密度可以变化，但不能破坏路网、点击、focus、高亮、信息框等核心交互。
5. 符号名称文字是否一直显示不是最核心，节点本体必须稳定存在。

## Proposed Design：分层渲染

我的方案是把当前单一 `symbol` 层拆成两个语义层：

### 1. `symbol-core`

职责：符号节点本体。

表现：

- 只画圆点 / 类型徽章 / 短类型字母。
- 不画完整符号名称。
- 代表“这个符号节点存在于此处”。

关键行为：

- 使用和当前 `symbol` 层相同的 `kind == symbol` 数据源。
- 继续使用 `zSym` 和 `symbolSafetyFilter()` 或后续更明确的 `revealZoom`。
- 一旦通过 filter，继续放大必须稳定显示。
- 不参与 collision hiding。

候选 MapLibre 配置：

```ts
{
    id: 'symbol-core',
    type: 'symbol',
    source: SOURCE_ID,
    filter: ['all', ['==', ['get', 'kind'], 'symbol'], symbolSafetyFilter()],
    minzoom: zSym,
    layout: {
        'icon-image': kindIconImage(),
        'icon-size': glyphSize(zSym, 0.8, 2.4),
        'icon-anchor': 'center',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-optional': false,
        'symbol-sort-key': currentPrioritySortKey,
    },
}
```

注意：`symbol-core` 不应该有 `text-field`，否则文字和节点本体仍然绑定在同一个 collision placement 生命周期里。

### 2. `symbol-label`

职责：符号名称文字。

表现：

- 显示完整符号名称。
- 可以跟随 zoom 渐显。
- 可以因碰撞隐藏。
- 不影响 `symbol-core` 是否存在。

候选 MapLibre 配置：

```ts
{
    id: 'symbol-label',
    type: 'symbol',
    source: SOURCE_ID,
    filter: ['all', ['==', ['get', 'kind'], 'symbol'], symbolSafetyFilter()],
    minzoom: zSym + 1,
    layout: {
        'text-field': ['get', 'name'],
        'text-font': [FONT_BOLD],
        'text-size': interpZoom(zSym + 1, 10, zSym + 5, 14),
        'text-anchor': 'top',
        'text-offset': [0, 1.5],
        'text-allow-overlap': false,
        'text-ignore-placement': false,
        'text-optional': true,
        'text-padding': 1,
        'text-max-width': 10,
        'symbol-sort-key': currentPrioritySortKey,
    },
}
```

### 3. 点击与交互迁移

所有与符号节点相关的交互都应该锚定 `symbol-core`：

- click
- hover
- selected node
- focus layer
- route highlight
- popup / side panel

`symbol-label` 只能是附属视觉信息，不能作为业务交互是否可用的依据。

### 4. 路网和 focus

当前已有共识：focus 线不应该单独画一套，而应该复用符号级和文件级路网。点击一个节点后：

- 当前节点的一跳符号级路网高亮。
- 如果相关符号分属不同文件，对应文件级路网也高亮。
- 同一条关系路径可以有不同 LOD 表达。
- 公共主路如果属于当前一跳关系路径实际走过的路段，应被高亮，但应通过样式表达“被当前选择使用”，而不是重新造一套 focus 线。

这次 `symbol-core / symbol-label` 拆分不应破坏这个逻辑。

### 5. 后端渐进式显现合同

现在符号有这些属性：

- `degree`
- `layoutRank`
- `loc`
- `isContainer`
- `minSymbolZoom`

当前显示优先级意图是：

1. `degree` 越高越优先。
2. `layoutRank` 越小越优先，也就是越靠文件中心越优先。
3. `loc` 越大越优先。
4. `isContainer=true` 有额外小权重。

但如果要彻底明确，建议后端产出一个显式 `revealZoom` 或更明确的 `visibilityRank`，让前端不要反推复杂优先级。请审核是否应该把这也纳入同一改造。

## 我担心的风险

请重点审核这些风险：

1. `symbol-core` 不参与 collision 后，密集区域是否会太满，是否影响阅读。
2. `symbol-core` 使用 `icon-allow-overlap: true` 是否会压住文件标签或其他地图元素。
3. `icon-ignore-placement: true` 是否会导致跨层 placement 行为不符合预期。
4. 点击事件从当前 `symbol` 层迁移到 `symbol-core` 是否会漏掉已有逻辑。
5. `queryRenderedFeatures` 如果用在 `symbol-label` 上，是否仍会造成“点不到”的错觉。
6. 如果 `symbol-core` 是 symbol layer 而不是 circle layer，是否仍可能被某些 MapLibre placement 机制影响。
7. 是否应该改用 `circle` layer 来画节点本体，彻底绕开 symbol collision。
8. 如果用 `circle` layer，现有类型徽章图标、字母、颜色、点击命中、排序、缩放尺寸如何迁移。
9. 当前 symbol icon 是 SDF 或 sprite 图标，`circle` layer 不能直接画类型字母；是否需要 `circle` + `symbol-abbrev` 两层。
10. 文件标签 `building-label` 仍然可见，是否应该在符号 LOD 后弱化、降低 opacity、或者让其不参与阻塞 symbol labels。
11. `symbol-label` 是否应该 `text-ignore-placement: true` 但 `text-allow-overlap: false`，还是保持当前碰撞。
12. 高亮选中节点是否应该用独立 overlay layer，避免选中态也被 collision 影响。

## 需要 Claude 回答的核心问题

请明确回答：

1. “节点本体层不参与 collision，名称标签层继续参与 collision”这个方向是否是根治问题的正确抽象？
2. `symbol-core` 继续使用 MapLibre `symbol` layer，但开启 `icon-allow-overlap: true` + `icon-ignore-placement: true`，是否足够保证单调可见？
3. 是否更应该用 `circle` layer 作为节点本体，从根上绕开 symbol placement？
4. 如果使用 `circle` layer，如何保留当前类型徽章信息：函数、方法、类、接口等？
5. 这次改造是否应该同时引入后端显式 `revealZoom`，还是先保留现有 `minSymbolZoom` + `symbol-sort-key`？
6. 如何确保点击、hover、focus、路网高亮、侧边信息框全部锚定稳定节点，而不是锚定可碰撞标签？
7. 哪些现有测试必须新增或修改？
8. 这套方案有没有明显的“看起来根治，实际上仍会被 MapLibre 机制影响”的漏洞？

## 我期望的最终实现方向

如果你同意，请给出更精确的一步到位实现建议。当前我倾向于：

1. `symbol-core` 使用 `circle` layer 画稳定节点底圆。
2. 再加一个很小的 `symbol-core-glyph` layer 画类型字母或图标；如果 glyph 被碰撞隐藏，不影响底圆存在。
3. `symbol-label` 只负责完整名称，允许碰撞隐藏。
4. 点击、hover、selected、高亮命中优先走 `symbol-core-hit` 或 `symbol-core`。
5. 后端补充 `revealZoom`，前端统一用 `zoom >= max(zSym, minSymbolZoom, revealZoom)` 控制节点渐显。
6. 选中节点 overlay 不参与 collision，永远显示选中轮廓。

请审核这个最终方向是否比“继续用 symbol layer 作为 core”更稳。

## 验证标准建议

请审核并补充以下验证：

1. 样式静态测试：`symbol-core` 或 `symbol-core-circle` 不允许有会被 collision 隐藏的配置。
2. Puppeteer zoom 序列测试：选一批高风险密集符号，记录首次出现 zoom，继续放大到最大业务 zoom，节点本体必须一直可查询。
3. 碰撞验证：符号名称可以消失，但节点本体不能消失。
4. 点击验证：点击节点本体后侧边信息框、关系路网、高亮都正常。
5. 文件标签验证：文件标签不会导致节点本体消失。
6. 视觉密度验证：密集文件内节点不会糊成完全不可读的一团；如果太密，要通过 revealZoom 和布局解决，而不是让 collision 随机删节点。
7. 回归验证：package label 在符号 LOD 后退场，文件 label 行为保持产品要求。

## 重要约束

1. 不能只给理论建议，必须评估 MapLibre 具体机制。
2. 不能建议“调小 icon size / 调 padding / 改 sort-key”作为根治方案，这些最多是辅助优化。
3. 必须尊重用户要求：一旦节点本体出现，继续放大不能消失。
4. 不要建议另起一套 focus 线，路网高亮应复用统一关系路网。
5. 不要把问题转移给用户手动切开关；默认体验必须正确。
6. 需要考虑部署后的可验证性，不允许只用 build 通过作为完成标准。
