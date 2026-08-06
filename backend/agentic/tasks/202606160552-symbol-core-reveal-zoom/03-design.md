## 候选方案

### 方案 A：只调 collision 参数

调小 icon/text、padding、sort key，或继续隐藏部分标签层。

结论：拒绝。只能缓解，不能保证“出现后不消失”。

### 方案 B：拆 `symbol-core` / `symbol-label`，但不做 `revealZoom`

节点本体脱离 collision，名称保留 collision。

结论：拒绝。会把“随机消失”换成“密集重叠”，不符合一步到位要求。

### 方案 C：`circle` layer 作为节点本体

天然绕开 symbol placement，再加 symbol glyph 显示类型字母。

结论：作为 fallback。它会丢失现有徽章 sprite 的复用优势，并额外引入 glyph 层复杂度。

### 方案 D：`symbol-core` 复用现有徽章 sprite + `symbol-label` 文本层 + spacing-aware `revealZoom`

节点本体仍使用 MapLibre symbol layer，但不含 text，开启 `icon-allow-overlap:true` 与 `icon-ignore-placement:true`；后端输出 `revealZoom` 管理密度。

结论：采用。

## 最终方案

### 后端

1. `symbolLayout` 增加：
   - `nearestSpacing`：当前符号到更高优先级已放置符号的最近距离。
   - `visibilityRank`：显式优先级，数值越高越优先。
2. 布局时复用已放置点集合计算最近邻距离。
3. GeoJSON symbol properties 新增：
   - `revealZoom`
   - `visibilityRank`
   - `nearestSymbolSpacingWorld`
4. `minSymbolZoom` 保留，继续代表边界安全距。
5. `revealZoom` 表达符号之间互不糊成一团所需的最小 zoom。
6. 前端实际显现门槛为：

```text
zoom >= max(zSym, minSymbolZoom, revealZoom)
```

### 前端样式

1. 新增 `SYMBOL_CORE_LAYER_ID = 'symbol-core'`。
2. 新增 `SYMBOL_LABEL_LAYER_ID = 'symbol-label'`。
3. 用 `symbolRevealFilter()` 替代旧 `symbolSafetyFilter()`：

```text
zoom >= max(minSymbolZoom, revealZoom)
```

`minzoom: zSym` 继续保留在图层级别。

4. `symbol-core`：
   - `icon-image: kindIconImage()`
   - `icon-size: glyphSize(zSym, 0.8, 2.4)`
   - `icon-allow-overlap: true`
   - `icon-ignore-placement: true`
   - 不含 `text-field`
5. `symbol-label`：
   - text-only
   - 保留 `text-allow-overlap:false`
   - 可被 collision 隐藏
   - 不参与交互命中
6. 弱化 selected neighborhood 时同时处理 `symbol-core` 与 `symbol-label` 的 opacity。

### 前端交互

所有原先锚定 `symbol` 的位置迁移到 `symbol-core`：

1. hover/probe 主循环。
2. contextmenu 查询。
3. symbol click 事件。
4. building-fill 点击护栏。
5. district-fill 点击护栏。
6. 空白点击 clearAll 判定。

`symbol-label` 不进入任何业务 `queryRenderedFeatures` layer 列表。

### 验证方案

1. `go test ./pkg/api/graph`。
2. `go test ./pkg/api/...`。
3. 前端 Docker build。
4. 样式静态检查：`symbol-core` 无 `text-field`，且 `icon-allow-overlap` / `icon-ignore-placement` 为 true。
5. 真实部署到 `3002/8082`。
6. Puppeteer 验证：
   - 符号首次出现后，继续放大仍能查询 `symbol-core`。
   - `symbol-label` 不作为点击命中层。
   - console error 为 0。

## 兼容性

- GeoJSON 增加字段不影响旧客户端。
- 旧 `symbol` layer id 被替换，当前同分支前端同步更新。
- focus/路网层不新建语义，保持既有统一路网高亮。

## 回滚

若视觉密度不可接受，可回滚本任务提交，恢复旧 `symbol` 层。若只需要调整密度，优先调整后端 `revealZoom` 参数，不恢复 collision 控制节点本体。
