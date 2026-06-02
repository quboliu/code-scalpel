# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep diagramSets/documents/space/scope in api.ts | 定位「我的资产」接口 | 成功，发现 studio.listAssets / diagramSets.list / space.listMyFiles |
| 2 | ls src/components + workbench + studio | 摸目录结构 | 成功 |
| 3 | Read api.ts 2428-2557 + grep StudioAsset 类型 | 确认 StudioAsset 字段与 listAssets 签名 | 成功，确定用 studio.listAssets 作单一数据源 |
| 4 | Read studio/page.tsx | 复用 openAsset 路由约定 | 成功（diagram→draw#load-diagram，doc→doc?doc） |
| 5 | grep workbench.* in i18n.tsx + 结构/签名 | 定位 en/zh 锚点与 t 插值 | 成功 |
| 6 | Edit i18n.tsx ×2 | 新增 workbench.explorer.* + workbench.home.* 中英 | 成功 |
| 7 | Write BucketExplorer.tsx | 左侧扁平文件树组件 | 成功 |
| 8 | Write workbench/layout.tsx | IDE 外壳两栏 + 折叠把手 | 成功 |
| 9 | Write workbench/page.tsx | 欢迎页 + 快捷启动 + 最近打开 | 成功 |
| 10 | test -d node_modules / which tsc | 找 TS 工具链 | 失败：worktree 与主 checkout 均无 node_modules，无全局 tsc，tsc 自检跳过 |
| 11 | grep lucide icons / accent token / Locale export | 静态核对 import/类型/token | 成功，全部确认存在 |
