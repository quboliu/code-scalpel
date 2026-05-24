# 202603110323-knowledge-generation-studio-lineage-phase1 方案设计

## 候选方案对比

### 方案 A：仅用前端现有 artifact 列表推导 lineage

优点：

- 不改后端
- 开发速度快

缺点：

- 受分页限制，lineage 可能不完整
- 需要前端猜测链路，可靠性差
- 无法为后续其他页面复用

### 方案 B：后端新增 artifact lineage 接口，前端按需渲染

优点：

- lineage 数据完整性更高
- 前端逻辑更简单
- 便于后续在其他 artifact 页面复用
- 不需要 schema 变更

缺点：

- 需要新增 DTO / service / handler / 前端 API 类型

## 最终方案与选择理由

选择方案 B。

原因：

- 当前 Studio 最大问题不是没有 `parent_artifact_id`，而是缺少可直接消费的 lineage 视图
- 既然 artifacts 列表分页且偏向“最近项”，就不适合继续让前端做不完整推导
- 本期改动可以保持 additive，风险低，收益直接

## 变更点清单

1. 后端新增 `GET /artifacts/:id/lineage`
2. service 层新增 lineage 查询能力
3. dto 层新增 lineage response
4. 前端 API 增加 `artifacts.getLineage`
5. Studio 页面新增 lineage summary 与 lineage timeline/navigation
6. i18n 增加 lineage 文案

## 接口/数据结构/配置变更

### 新接口

- `GET /api/v1/artifacts/:id/lineage`

### 响应草案

```json
{
  "selected_artifact_id": "uuid",
  "root_artifact_id": "uuid",
  "artifacts": [
    {
      "id": "uuid",
      "version_no": 1,
      "parent_artifact_id": null
    },
    {
      "id": "uuid",
      "version_no": 2,
      "parent_artifact_id": "uuid"
    }
  ],
  "total": 2
}
```

### 配置变更

- 无

### 数据库变更

- 无

## 兼容性影响

- additive API，不影响现有 artifact/read/revision 接口
- Studio 新增 lineage 视图，但现有 artifact workspace tab 与详情逻辑保持不变
- 继续沿用当前线性 revision 假设；若未来出现分叉，可在 phase2 扩展为树形视图

## 回滚方案

1. 回滚后端 lineage handler/service/dto 注册
2. 回滚前端 `getLineage` 调用与 Studio lineage UI
3. 重新构建 `server` 和 `frontend`

由于本次无 schema 变更，回滚仅涉及代码与部署镜像替换。

## 验证方案

- `go test -buildvcs=false ./...`
- `npm --prefix web/app run build`
- 如可行，补一个本地 API smoke：
  - `GET /artifacts/:id/lineage`
- Studio 手工验证：
  - lineage 可见
  - 当前版本高亮
  - 点击 lineage 节点后可切换 artifact 详情
  - feedback/revision/download/report/workflow 仍可用
