# 04 部署与验证

## 文档信息

- Task ID: `202603100322-files-cache`
- 需求标题: 文件树与文件内容缓存
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/files ./pkg/api/upload ./pkg/api ./pkg/metrics
docker compose -f deployments/docker-compose.yml up -d --build server
```

- 结果：
  - API 相关编译链路通过
  - `server` 成功重建并重启

## 2. 单元测试

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/files ./pkg/api/upload ./pkg/api ./pkg/metrics
```

- 结果：通过
- 输出摘要：
  - `? github.com/quboliu/code-scalpel/backend/pkg/api/files [no test files]`
  - `? github.com/quboliu/code-scalpel/backend/pkg/api/upload [no test files]`
  - `? github.com/quboliu/code-scalpel/backend/pkg/api [no test files]`

## 3. 集成测试

- 本次未新增自动化集成测试
- 替代方式：执行真实 tree/content 请求与重新上传失效验证

## 4. 核心场景冒烟验证

- 使用已有测试项目：`f3104e65-e367-4d7c-a2fa-31ea67a6329d`
- 连续两次请求：
  - `GET /api/v1/projects/:id/files/tree`
  - `GET /api/v1/projects/:id/files/content?path=main.go`
- 然后对同一项目重新上传 ZIP 并调用 `upload-complete`
- 再次请求 `files/tree`

### 4.1 关键验证证据

- tree metrics：
  - `TREE_MISS_BEFORE=0`
  - `TREE_MISS_AFTER=1`
  - `TREE_HIT_AFTER=1`
- content metrics：
  - `CONTENT_MISS_BEFORE=0`
  - `CONTENT_MISS_AFTER=1`
  - `CONTENT_HIT_AFTER=1`
- archive metrics：
  - `ARCHIVE_MISS_BEFORE=0`
  - `ARCHIVE_MISS_AFTER=1`
  - `ARCHIVE_HIT_AFTER=3`
  - 重新上传并失效后：`ARCHIVE_MISS_FINAL=2`
- tree 重新上传后：
  - `TREE_MISS_FINAL=2`

结论：
- 第二次 tree 请求命中缓存
- 第二次 content 请求命中缓存
- 上传完成后缓存失效，再次请求重新回源

## 5. 部署步骤记录

1. 在 `files.Service` 中增加项目 ZIP、文件树和文件内容缓存
2. 在 `upload.Service` 中接入项目缓存失效
3. 在 `router` 中将 files 服务注入 upload 服务
4. 新增文件缓存 metrics
5. 重建并重启 `server`
6. 执行 tree/content 连续访问和重新上传冒烟验证

## 6. 实际验证结果

- AC-1 通过：tree/content 接口正常返回
- AC-2 通过：tree/content 的 hit metrics 均增加
- AC-3 通过：重新上传后 tree/archive miss 再次增加，说明失效生效
