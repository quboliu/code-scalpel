# 修改说明

## 核心改动

1. **后端 bootstrap**：启动时自动导入 14 个系统模板到数据库（slug 去重）
2. **后端 engine 扩展**：DTO 验证新增 graphviz/d2/plantuml
3. **后端 API 增强**：列表接口返回 default_version.template_body（供前端渲染预览）
4. **D2 渲染服务**：自建 Go HTTP wrapper + d2 CLI，Docker 容器部署
5. **前端渲染组件**：统一 GraphRenderer 支持 4 种引擎
6. **前端列表页**：卡片带实时渲染预览（有 body 时渲染，无 body 时渐变色块）
7. **前端详情页**：左右分栏（暗色编辑器 | 实时渲染预览）

## 改动文件

| 文件 | 变更 |
|------|------|
| `internal/bootstrap/seed_templates.go` | **新增**：系统模板导入 |
| `pkg/api/template/dto.go` | **修改**：engine 验证扩展 + VersionSummary 含 template_body |
| `pkg/api/template/service.go` | **修改**：导出 LoadTemplateSummaries |
| `pkg/api/template/handler.go` | **修改**：列表接口加载 version summary |
| `pkg/api/router.go` | **修改**：新增 /render/d2 代理端点 |
| `cmd/server/main.go` | **修改**：调用 EnsureSystemTemplates |
| `deployments/docker/d2-renderer/` | **新增**：D2 渲染服务 |
| `deployments/docker-compose.yml` | **修改**：新增 d2-renderer 服务 |
| `web/app/src/components/graph-renderer/index.tsx` | **新增**：统一渲染组件 |
| `web/app/src/components/templates/template-list.tsx` | **重写**：卡片带渲染预览 |
| `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx` | **重写**：分栏编辑器 |
| `web/app/src/lib/preset-templates.ts` | **修改**：新增引擎预置模板 |
| `web/app/src/lib/api.ts` | **修改**：engine 类型放宽、VersionSummary 加 body |
