# 02 现状分析

## 文档信息

- Task ID: `202603100322-files-cache`
- 需求标题: 文件树与文件内容缓存
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/files/service.go) | 文件树和文件内容读取 |
| [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/upload/service.go) | 上传完成确认 |
| [router.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/router.go) | 依赖装配 |

## 2. 当前调用链

```text
GET /files/tree
  -> files.Service.GetTree
  -> openProjectZip
  -> S3 ObjectExists
  -> DownloadToFile
  -> zip.OpenReader
  -> buildZipIndex
  -> buildTree

GET /files/content
  -> files.Service.GetContent
  -> openProjectZip
  -> S3 ObjectExists
  -> DownloadToFile
  -> zip.OpenReader
  -> buildZipIndex
  -> readZipFile
```

## 3. 当前实现机制

- 每次 tree/content 请求都会重新下载 ZIP
- 每次都会新建临时目录
- 每次都会重新打开 ZIP 和重新构建索引
- 当前没有任何 cache hit / miss 观测

## 4. 已知问题

- 同一项目被多人查看时会重复做相同工作
- content 请求甚至会重复构建整个 ZIP 索引
- 上传新文件后也没有显式缓存失效机制，因为当前根本没有缓存

## 5. 上下游影响

### 5.1 上游

- Web 文件树页
- Web 文件预览页

### 5.2 下游

- MinIO/S3 下载压力
- API Server 本地 IO
- 临时目录数量

## 6. 现状结论

当前文件浏览路径没有任何结果复用。最小可行路径是在 `files.Service` 内部增加进程内短时缓存，并在 `upload-complete` 成功后主动失效项目缓存。
