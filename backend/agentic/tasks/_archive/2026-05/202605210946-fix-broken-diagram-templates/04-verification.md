# 部署与验证

## 文档信息

- Task ID: 202605210946-fix-broken-diagram-templates
- 日期: 2026-05-21

## 一、构建检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译（含 //go:embed 重新打包模板） | `go build ./...` | ✅ 通过 |
| server 镜像重建 | `docker compose build server` | ✅ Built |

## 二、逐图渲染验证（症状级）

每张修复后的模板文件经其引擎对应的服务端渲染器实测：

| 图 | 引擎 | 渲染器 | 结果 |
| --- | --- | --- | --- |
| 静态资源提供 | d2 | d2-renderer | ✅ 输出合法 SVG |
| 动态资源提供 | d2 | d2-renderer | ✅ |
| 总的逻辑流程 | d2 | d2-renderer | ✅ |
| 一个etcd封装的逻辑(…) | d2 | d2-renderer | ✅ |
| nodeMergeJoin的状态图繁版 | d2 | d2-renderer | ✅ |
| longhorn…最简版 | d2 | d2-renderer | ✅ |
| node-edge | d2 | d2-renderer | ✅ |
| 测试 | graphviz | go-graphviz | ✅ `OK 25599 bytes` |
| 实验 | mermaid | mermaid-cli | ✅ 输出 16967 bytes SVG |

## 三、现网生效验证

1. 重建 server 镜像（修复后的模板已 `//go:embed` 重新打包）并重新部署。
2. 用直接 SQL 把现网 9 个 builtin 行的 `source` 更新为修复版、
   `thumbnail_status` 重置为 `pending`。
3. ThumbnailRunner reconciler 自动重渲染。最终状态：

```text
全库:  ready 140 | failed 3
9 张目标图: 全部 ready
剩余 failed 3 个:
  - 任期号的变更 (graphviz)   —— 源码 0 字节空文件，内容缺失，非本任务范围
  - 空白画布（Draw.io）        —— 有意留空的占位模板，预期 failed
  - 空白画布（Excalidraw）     —— 同上
```

## 四、缩略图代理端点抽查

`GET /api/v1/diagrams/:id/thumbnail` 对修复后的图：

```text
nodeMergeJoin的状态图繁版 (d2)  -> HTTP 200, 192368 bytes, 合法 SVG
测试 (graphviz)                -> HTTP 200, 25599 bytes,  合法 SVG
实验 (mermaid)                 -> HTTP 200, 16973 bytes,  合法 SVG
```

## 五、fresh deploy 正确性

- 9 个模板文件已修复并将随提交入库；server 镜像已重建，`//go:embed`
  打包的是修复版。
- 空库 fresh deploy 时 `EnsureBuiltinDiagramSetsFromTemplates` 读取的即
  修复后的模板文件，故新部署得到的也是正确版本。

## 六、验证结论

- 用户列出的 9 张坏图全部修复，经各引擎渲染器症状级验证通过、现网
  `thumbnail_status` 均为 `ready`、代理端点返回合法 SVG。
- fresh deploy 路径（模板文件 + 重建镜像）已同步为修复版本。
- 待用户浏览器目测：打开 `/diagram-sets`，确认这 9 张卡片正常显示缩略图。
