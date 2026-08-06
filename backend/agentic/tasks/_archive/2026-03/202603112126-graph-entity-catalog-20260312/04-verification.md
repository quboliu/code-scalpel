# 部署与验证

## 构建检查

- Next.js 构建通过（`npx next build`）
- 目录页面成功编译并生成 `catalog` 路由

## 部署

- Worker 镜像重新构建并部署（包含字段提取代码）
- Frontend 镜像重新构建并部署（包含实体目录页面增强）
- 项目重新分析完成（force=true），状态 success

## API 验证

### Catalog Summary

```json
{
    "counts": [
        {"type": "Function", "count": 31039},
        {"type": "Method", "count": 24782},
        {"type": "Field", "count": 20211},
        {"type": "Struct", "count": 4654},
        {"type": "Package", "count": 715},
        {"type": "Interface", "count": 426}
    ],
    "total": 81827
}
```

Field 类型已出现，共 20,211 个字段实体。

### Struct → Field 关系验证

以 `archive/tar.Header` 结构体为例，entityRelations API 返回：
- 多条 outgoing CONTAINS 边指向 Field 类型（AccessTime, ChangeTime, Devmajor, Devminor 等）
- 每个 Field 包含 qualified_name 和 file 位置信息

## 验证结果

| 编号 | 验证项 | 状态 |
|------|--------|------|
| V1 | 页面编译通过 | 通过 |
| V2 | 左侧类型列表含 Field 类型 | 通过（20,211 个） |
| V3 | Struct → Field CONTAINS 关系存在 | 通过 |
| V4 | Worker 重建并重新分析 | 通过 |
| V5 | Frontend 重建部署 | 通过 |
