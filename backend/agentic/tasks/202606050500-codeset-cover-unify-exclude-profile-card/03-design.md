# 03 方案设计（纯前端，doc-collections/page.tsx）

## 封面统一（part 1）

- DocCard / DocListItem：`emoji = doc.icon || firstEmoji(doc.title) || '📄'`（删 `doc.title.charAt(0)`）→ 无 emoji 文档一律 📄，与内置文章卡一致。
- CodesetFileCard 图标块：`<FolderGit2 h-5 w-5>` → `<div ... text-[20px]>📄</div>`（与 DocCard 图标块同款）。
- CodesetFileRow 图标：`<FolderGit2 h-[18px]>` → `📄`（与 DocListItem 同款）。

## profile-card 不入库（part 2）

- `isProfileCardName(n) = n==='profile-card.md' || n==='profile-card.en.md'`。
- `visibleDocuments = allDocuments.filter(d => !(d.source_space_item_id && isProfileCardName(d.title)))` —— 隐藏已接入的画像卡（靠 source 溯源 + 文件名双判，避免误伤同名手建文档）。
- `visibleCodesetFiles = spaceMarkdownFiles.filter(f => !isProfileCardName(f.name))` —— 排除来源画像卡文件。
- feed 用 visibleDocuments / visibleCodesetFiles；来源 facet 计数与 `hasCodesetFiles` 同步。
- 其他 markdown 文章不受影响（照常聚合 + 懒接入）。

## 取舍

- 仅隐藏已接入画像卡 Document，不删 DB 行（"不加载"=不展示；删除是破坏性，留 follow-up）。
- 纯前端，无后端/接口改动，无 server 重建。

## 验证

tsc + next build；frontend-verify：量化无 profile-card 卡、无单字母封面、全 📄；来源计数正确；console error=0。
