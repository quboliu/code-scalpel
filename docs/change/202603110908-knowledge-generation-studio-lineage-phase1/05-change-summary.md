# 202603110323-knowledge-generation-studio-lineage-phase1 修改说明

## 改了什么

- 新增 artifact lineage 查询接口：`GET /artifacts/:id/lineage`
- 后端新增 lineage DTO 与 service 查询逻辑
- Studio 新增 revision lineage 视图与版本切换入口
- 前端 API 类型与中英文文案同步更新

## 为什么这么改

当前 revision 数据已经存在，但 Studio 仍依赖最近 artifact 平铺列表，用户需要手动扫描 `version_no` 和 `parent_artifact_id` 才能理解链路。新增 lineage API 后，Studio 可以直接按完整链路渲染 revision history，降低操作成本并为后续 diff / publish / lineage phase2 打基础。

## 改动了哪些文件

- `pkg/api/artifact/dto.go`
- `pkg/api/artifact/service.go`
- `pkg/api/artifact/handler.go`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `docs/change/202603110323-knowledge-generation-studio-lineage-phase1/*`

## 是否有配置变更/接口变更/数据变更

- 配置变更：无
- 数据库变更：无
- 接口变更：有，新增 `GET /api/v1/artifacts/:id/lineage`
- 现有接口行为变更：无

## 是否需要回滚预案

需要，但回滚较简单。

回滚方式：

1. 删除 lineage handler/service/dto 与路由注册
2. 回滚前端 lineage 查询与 UI
3. 重新构建 `server`、`frontend`

## 已知限制

- 当前 lineage 展示按“线性 revision 链”设计
- 本次未实现分叉 revision tree 展示
- 当前仅完成 API / route 级 smoke，尚未完成浏览器点击级 E2E 验证
