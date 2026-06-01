# 04 部署与验证：S7 Label（二期）

- Task ID: 202606010014-studio-user-creation-home / 切片 S7
- 日期: 2026-06-01
- 设计依据: `03b-design-public-library-and-labels.md` 第二节
- 级别: P（动 DB schema）

## 一、变更范围

S7a 后端（commit 3f772c6）：
- models：StudioLabel + LabelDiagramSet + LabelDocument（复合主键）。
- migrate_studio_labels：join 表 FK（ON DELETE CASCADE）+ 反查索引；三表与 (owner,name) 唯一索引由 AutoMigrate 建。
- pkg/api/label：service/handler/dto。`/studio/labels` CRUD + `/:id/attach`、`/:id/detach`。owner 一致校验（diagram=owner_id；doc=created_by + collection.owner_id）。
- Studio 聚合 `?label=<id>`：经 label 包解析命中 ID 集合，传入两侧 StudioListFilter.IDs（nil=不限/空=空结果）；卡片附 `label_ids`。

S7b 前端：
- api.ts：`studio.labels.list/create/update/delete/attach/detach` + `listAssets({label})` + `StudioAsset.label_ids` + `StudioLabel` 类型。
- Studio 页：标签筛选条（单选 + 全部 + X 复位）、管理标签下拉（新建 + 删除）、卡片标签下拉（勾选挂/卸）、卡片标签 chip 展示。
- i18n：`studio.labels.*`（中英）。

## 二、构建/单测

- `go build ./...` → 通过。
- 新增 `pkg/api/label/service_test.go`：owner 隔离（B 不能改/删/读 A 标签）、(owner,name) 唯一冲突、跨 owner 同名允许、attach owner 一致性（A 不能挂 B 的 asset → ErrAssetNotOwned）、AssetIDsForLabel/LabelsForAssets owner-scoped、detach。`go test ./pkg/api/label/ ./pkg/api/studio/ ./pkg/api/diagramset/ ./pkg/api/doccollection/` 全过。
- `npx tsc --noEmit` → 0 error。

## 三、真实端点症状级验证（隔离栈 server :8580）

镜像 `code-scalpel-server:studio-label` 从 worktree 重建；fresh stack。迁移日志确认
`MigrateStudioLabels: label tables FK/index ready`；三表 + 4 个 `fk_label_*` 外键就位。
（template→diagramset 迁移的 column/constraint 报错为既有幂等迁移在 fresh DB 上的无害噪声。）

curl（全过）：
- 创建标签 200；同名 409。
- attach 自己的 diagram/doc 各 200。
- owner 隔离：B attach 到 A 的标签 → 404；B `GET /studio/labels` total=0。
- `GET /studio/assets?label=<id>`：total=2、含 diagram+doc、卡片 `label_ids` 含该标签。
- detach diagram 后 → total=1。
- delete 标签 204；删后 labels total=0；`label_documents` 行数=0（FK cascade 清成员）。

puppeteer（用户 A token 注入，dev :3400 → server :8580）：
- 标签筛选条渲染、显示预置标签 chip（含计数）。
- 点击标签 chip：卡片 16 → 1（仅挂该标签的 diagram）；再点 toggle off → 回到 16。
- 「管理标签」下拉打开 → 输入「UILbl」→「添加」→ 标签条出现新标签。
- console 0 error。

> 过程教训：headless 下合成 `element.click()` 不触发 Radix 依赖的 pointerdown，导致下拉/toggle 误报未触发；用 `elementHandle.click()`（真实鼠标，含 pointer 事件）后全部通过——是测试夹具问题，非应用缺陷（已取证区分）。普通 `<button onClick>`（筛选 chip）合成 click 即可。

## 四、P 级附加

- 兼容：纯新增表 + 新增路由 + Studio 可选参数，存量零影响。
- 回滚：下线 `/studio/labels` 路由 + 前端入口；表保留不破坏旧查询；必要时 DROP 三表。
- 监控点：attach owner 一致校验拒绝率（异常高=前端传错 asset）、label 唯一冲突 409 频次。

## 五、结论

S7 Label 闭环：owner-scoped 标签 + 每类型 join 表 + owner 一致校验 + Studio 按标签筛选 + 前端筛选/管理/挂卸 UI，单测 + 真实端点 curl + 浏览器三层症状级验证通过。
