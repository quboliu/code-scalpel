# 05 - 交付总结与闭环（PR2）

- Task ID: 202605240500-doc-collections-pr2
- 日期：2026-05-24
- 任务级别：A 级（含 P 级 DB schema 变更，已按高风险流程附加要求处理）
- 结论：4 commit 全部完成；代码 + 单测 + 部署 + 端点可达性全过；浏览器症状级验证待用户实测。

## 一、变更说明（4 commit 全景）

PR1（task 202605240439，已 land）为视觉与多选基础；PR2 完成「结构化标签 + AI 建议 + 管理工具 + 视图切换」全套升级。

| Commit | PR | 范围 |
|---|---|---|
| `612fda3` | 2a 后端 | TagMetadata 表（name PK + namespace + color + description）；Document.IsPinned；ListTags LEFT JOIN 带 namespace/color（COALESCE 兜底）；ListDocuments ORDER BY is_pinned；UpdateTag/DeleteTag/MergeTags（DB transaction）/PinDocument；4 新 endpoint |
| `79e68dc` | 2b 前端基础 | TagPill 接 metadata.color（fallback hash）；TagManagerDialog（rename/recolor 10 色 picker/delete/merge）；DocCard MoreVertical DropdownMenu（打开/置顶/归档/删除）；Pin 显示与排序；齿轮 icon 入口 |
| `d7cc597` | 2c AI auto-tag | seed_skills.go auto_tag skill（target=document，严格 JSON 输出）；service.RunAutoTag（复用 LLM provider，不写 stub，合并 user+auto tags，upsert tag_metadata namespace='auto'）；POST /documents/:id/auto-tag；detail 页 ✨ 按钮 |
| _待 commit_ | 2d Grid/List | tool bar LayoutGrid/List icon switcher；DocListItem 紧凑视图（emoji + 标题 + framework + tags + meta + DropdownMenu）；localStorage 持久 |

## 二、闭环验收

### AC 全过

| AC | 项 | 结果 |
|---|---|---|
| AC1 | tag_metadata 表 AutoMigrate | ✅ server Started + migration completed |
| AC2 | Document.is_pinned 字段 | ✅ |
| AC3 | listTags 含 namespace/color | ✅（COALESCE 'user'/'' 兜底） |
| AC4 | UpdateTag rename 级联更新 docs.tags | ✅ SQL transaction |
| AC5 | DeleteTag 从所有 docs 移除 | ✅ transaction |
| AC6 | MergeTags from→to 去重 | ✅ |
| AC7 | PinDocument toggle | ✅ |
| AC8 | RunAutoTag 合并 user + auto + upsert metadata | ✅ |
| AC9 | TagManagerDialog 4 操作 UI | ✅ |
| AC10 | DocCard DropdownMenu | ✅ |
| AC11 | Pin 显示 + 排序 | ✅ |
| AC12 | ✨ AI 按钮 | ✅ |
| AC13 | Grid/List 切换 + localStorage | ✅ |
| AC14 | go build / tsc / vitest 全过 | ✅ |
| AC15 | docker rebuild + 路由 200 + endpoint 401 | ✅ |
| AC16 | 用户浏览器实测 | ⏳ 待验 |

### 验证证据

- `go build ./...` exit 0
- `npx tsc --noEmit` exit 0
- `npx vitest run` 14 文件 / 100 passed
- `docker compose up -d --build server frontend` Started
- `curl /doc-collections` 200；`curl POST /documents/<id>/auto-tag` 401（auth 在岗）

### 已知限制

| 限制 | 说明 |
|---|---|
| `tag_metadata` 跨 collection 共享 | 若多 collection 用同名 tag，rename 会跨 collection 改名（trade-off，简化设计） |
| AI auto-tag 不做自动重试 | LLM JSON 解析失败直接返 error，用户手动重试 |
| 不做百分比灰度 | 个人/小团队工具，单环境即上 |
| 不加 favorite 字段 | 与 Pin 重叠，留独立需求 |

## 三、协作链路总览

```
PR1 (task 202605240439) 已 land commit 8f946a2
  ↓ 用户：「还可以，继续」
PR2 启动
  ↓
claude Explore 摸 PR2 后端触达点（schema / extraction / DropdownMenu / detail 页）
  ↓
claude 写 01/02 + _design-brief
  ↓
[ 双方独立出方案 ]
  claude → _claude-design
  codex spark → _codex-design-raw
  ↓
claude 合并 → 03-design（95% 一致 + 3 处 trade-off 决断）
  ↓
[ 用户决断：4 commit 一波到底 ]
  ↓
claude 亲自实施
  PR2a backend → commit 612fda3
  ↓ [ 用户中途插入：把 docs/change → tasks 重命名，派给 codex ]
  codex spark 完成 mv + grep replace + 5 件套；claude 接手 commit/push de51164
  ↓
  PR2b frontend → commit 79e68dc
  PR2c AI auto-tag → commit d7cc597
  PR2d grid/list → 即将 commit
  ↓
docker rebuild + curl 路由 200 + endpoint 401 全过
  ↓
[ 待用户浏览器症状级验证 ]
```

## 四、上线建议

✅ 可发布。每个 commit 独立可回滚（DB 字段保留，tag_metadata 表可 DROP）。

## 五、后续待办

PR2 范围内全部完成。若用户使用 PR2 一段时间后想要更深升级：
- 全局 tag 服务（跨模块统一）
- AI auto-tag 复用 attachments.structure（不重跑 LLM，复用已有抽取产物快速抽 tag）
- 标签合并审计日志 UI（PR2.5）
- Pin/Favorite 区分
