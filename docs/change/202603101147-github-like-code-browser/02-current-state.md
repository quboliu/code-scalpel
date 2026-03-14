# 02 现状分析

## 文档信息

- Task ID: `202603101147-github-like-code-browser`
- 需求标题: 仓库文件页升级为 GitHub 风格在线代码浏览器
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/projects/[id]/files/page.tsx`
- 关键服务: `pkg/api/files/service.go`
- 关键页面: `web/app/src/app/(dashboard)/projects/[id]/files/page.tsx`
- 配置位置: 无专用配置，复用全局 API / 前端配置

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/projects/[id]/files/page.tsx` | 当前文件页 | 是 |
| `web/app/src/lib/api.ts` | 文件接口类型与请求封装 | 是 |
| `web/app/src/lib/i18n.tsx` | 文件页文案 | 是 |
| `pkg/api/files/service.go` | ZIP 树与文件内容读取 | 是 |
| `pkg/api/files/dto.go` | 文件树/文件内容响应 DTO | 是 |
| `pkg/api/files/handler.go` | 文件接口入口 | 可能小改或不改 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户访问 /projects/:id/files
  -> 前端请求 /projects/:id/files/tree
  -> 后端从 ZIP 缓存构建树
  -> 前端点击文件后请求 /projects/:id/files/content?path=...
  -> 后端读取 ZIP 内目标文件并返回内容
```

### 2.2 关键调用说明

- `api.files.tree(projectId)` 获取完整树。
- `api.files.content(projectId, filePath)` 获取单文件内容。
- `Service.GetContent` 依赖 ZIP 索引查找条目，再按上限读取内容。

## 3. 当前实现机制

### 3.1 功能行为

- 页面左侧展示目录树，支持基础过滤。
- 页面右侧展示文件内容或二进制提示。
- 初始自动展开根目录下一层目录。

### 3.2 关键逻辑

- 服务端会对 ZIP 路径做清洗，避免非法路径访问。
- 服务端使用项目级 ZIP 缓存与内容缓存，减少重复下载。
- 文件内容最大预览 `512KB`，超限时返回 `truncated=true`。

### 3.3 已有保护/约束

- 项目访问需要通过 JWT 与项目权限校验。
- 路径读取只允许 ZIP 索引中存在的条目。
- 二进制内容不会直接按 UTF-8 原样输出。

## 4. 已知问题

- 页面状态仅存在组件本地 state，刷新后丢失当前文件。
- 文件预览只有纯文本 `pre`，没有行号与更强阅读结构。
- 缺少面包屑、文件扩展名标签、目录统计、代码阅读辅助。
- 搜索只做简单过滤，没有和当前选中文件联动。
- 当前 DTO 元信息较少，前端难以做更丰富的文件头展示。
- Dashboard 外层和文件页都未建立独立滚动上下文，长文件会触发整页滚动，左侧导航和目录树一起移动。
- 文件阅读区固定深色背景，没有任何主题切换能力。
- 行数虽然已具备后端字段基础，但前端展示不够明确，缺少“总行数”这一直接信息表达。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 文件页前端布局与交互
- 文件树与文件内容 API
- 国际化字典

### 5.2 相关接口

- `GET /api/v1/projects/:id/files/tree`
- `GET /api/v1/projects/:id/files/content?path=...`

### 5.3 相关配置

- 无新增配置项

### 5.4 相关表结构 / 存储结构

- PostgreSQL: 无直接表结构依赖变化
- S3/MinIO: 继续读取项目源码 ZIP
- 内存缓存: 继续使用 `projectCache` 与 `contentCache`

## 6. 上下游影响

### 6.1 上游依赖

- 项目必须已有源码 ZIP
- 文件树与内容接口必须稳定返回

### 6.2 下游影响

- 用户将更频繁使用文件页，页面性能和错误提示会更敏感
- 若 DTO 扩展，前端调用方需同步更新类型定义

## 7. 现状结论

- 当前方案是否满足需求: 不满足
- 主要缺口: 缺少 GitHub 风格浏览器的核心体验、可分享状态、正确的固定侧栏滚动模型，以及可切换的阅读主题
- 后续设计重点: 在不改变存储模型的前提下增强 DTO、状态管理、代码展示结构、独立滚动布局和阅读主题切换
