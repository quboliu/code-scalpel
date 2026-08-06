# 04 - 验证与部署记录（PR2）

- Task ID: 202605240500-doc-collections-pr2
- 日期：2026-05-24
- 范围：4 commit（PR2a-d）

## 一、改动文件清单

### 后端

| 文件 | 类型 | PR | 改动 |
|---|---|---|---|
| `internal/models/tag_metadata.go` | 新增 | 2a | TagMetadata 表 |
| `internal/models/document.go` | 修改 | 2a | 加 IsPinned |
| `cmd/server/main.go` | 修改 | 2a | AutoMigrate 加 TagMetadata |
| `pkg/api/doccollection/dto.go` | 修改 | 2a | DocumentResponse + TagCount 扩字段 + 3 个新 Request |
| `pkg/api/doccollection/service.go` | 修改 | 2a/c | ListTags LEFT JOIN；ListDocuments 加 is_pinned ORDER；UpdateTag/DeleteTag/MergeTags/PinDocument；RunAutoTag |
| `pkg/api/doccollection/handler.go` | 修改 | 2a/c | 5 新 endpoint |
| `internal/bootstrap/seed_skills.go` | 修改 | 2c | auto_tag skill + docAutoTagPrompt |

### 前端

| 文件 | 类型 | PR | 改动 |
|---|---|---|---|
| `web/app/src/lib/api.ts` | 修改 | 2a/c | DocumentItem.is_pinned + DocumentTagCount.color/namespace；updateTag/deleteTag/mergeTags/pin/runAutoTag |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 修改 | 2b/d | TagPill + DocCard 接 color + DropdownMenu + Pin 显示 + 排序；齿轮 icon → TagManagerDialog；Grid/List 切换；DocListItem 紧凑视图 |
| `web/app/src/components/doc-collection/TagManagerDialog.tsx` | 新增 | 2b | rename/recolor/delete/merge |
| `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 修改 | 2c | TagInput 旁 ✨ AI 建议按钮 |

## 二、自动验证

### 2.1 后端编译

```bash
go build ./...
```
✅ exit 0

### 2.2 前端

```bash
cd web/app
npx tsc --noEmit  # exit 0 (services-i18n.test 2 个 type warning 是上次合并债)
npx vitest run    # 14 文件 / 100 case 全过
```

### 2.3 部署

```bash
cd deployments
docker compose up -d --build server frontend
```
✅ server + frontend Started；AutoMigrate 自动建 tag_metadata 表 + 加 documents.is_pinned 字段；seed 自动 upsert auto_tag skill

### 2.4 端点可达

| Endpoint | 期望 | 实测 |
|---|---|---|
| `GET /doc-collections` | 200 | ✅ |
| `POST /documents/<uuid>/auto-tag` 无 token | 401 | ✅ |
| `POST /documents/<uuid>/pin` 无 token | 401 | ✅ |
| `PATCH /document-collections/<uuid>/tags/test` 无 token | 401 | ✅ |

## 三、Commit 历史

| Hash | PR | 主题 |
|---|---|---|
| `612fda3` | 2a | backend tag metadata + CRUD + pin |
| `79e68dc` | 2b | frontend tag manager + dropdown + pin UI |
| `d7cc597` | 2c | ai auto-tag (skill + service + endpoint + ui) |
| _待 commit_ | 2d | grid/list view switch |

## 四、用户浏览器症状级验证清单

在 `http://192.168.67.3:3000/doc-collections`：

### PR2b 标签管理 + DropdownMenu + Pin

| P0 | 顶部 tag bar 旁齿轮 icon「管理」可见 |
| P0 | 点齿轮 → TagManagerDialog 弹窗列出全部 tag（含色块、count、namespace） |
| P0 | Tag 旁 ✏️ 按钮 → inline rename → Enter 提交，全卡片该 tag 同步改名 |
| P0 | 🎨 按钮 → 10 色 picker → 选色后该 tag 在卡片/顶栏全站同步 |
| P0 | 🔀 按钮 → 标记 from → 点另一 tag → 「合并到此」按钮 → 合并 |
| P0 | 🗑️ 按钮 → 二次 confirm → 删除（所有文档移除该 tag） |
| P0 | DocCard 右上常驻 MoreVertical (⋮) → 弹 DropdownMenu（打开/置顶/归档/删除） |
| P0 | 置顶后 DocCard 左上出现金色 Pin icon，列表中排到前面 |

### PR2c AI auto-tag

| P0 | doc detail 页 TagInput 旁可见 ✨ 「AI 建议」按钮 |
| P0 | 文档为空时按钮 disabled；写正文后可点 |
| P0 | 点击 → LLM 调用 → 成功后 tags 多出 3-5 个新 tag（auto namespace，「AI」小标记） |
| P1 | 失败时显示 error toast，不污染 tags |

### PR2d Grid/List 切换

| P0 | 搜索框右侧 LayoutGrid / List icon toggle 可见 |
| P0 | 点 List → 列表视图（紧凑横排，每条一行：emoji + 标题 + framework + tags + meta + ⋮） |
| P0 | 刷新页面后视图状态记忆（localStorage） |

### PR1 回归（不应坏掉）

| P3 | Hero 卡封面渐变色块 + emoji 仍正常 |
| P3 | 多选 OR 过滤仍工作 |
| P3 | hover preview tooltip 仍弹出 |
| P3 | 顶部 sticky header + 标签 >12 折叠 |

## 五、回滚

每个 commit 独立 `git revert`；DB 字段保留（GORM 不会 auto-drop），数据安全。tag_metadata 表可独立 DROP 不影响主数据。
