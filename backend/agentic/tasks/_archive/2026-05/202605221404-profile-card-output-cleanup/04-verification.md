# 部署与验证

## 文档信息

- Task ID: `202605221404-profile-card-output-cleanup`
- 日期: 2026-05-22

## 构建与测试

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 定向 Go 测试 | `/usr/local/go/bin/go test ./pkg/agent ./internal/bootstrap` | 通过 |
| 全量 Go 测试 | `/usr/local/go/bin/go test ./...` | 通过 |
| Docker server 构建 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 通过，`codescalpel-server` 已重建并启动 |

说明：第一次使用 `gofmt` 时当前 shell 的 `PATH` 未包含 `/usr/local/go/bin`，因此改用本机 Go 绝对路径执行，后续测试均通过。

## 评审验证

| 验证项 | 结果 |
| --- | --- |
| agy 方案与代码评审 | 有条件通过 |
| agy 必改项 | 已采纳，修正“以下是/下面是”正文误判问题 |
| agy 建议项 | 已采纳，降低英文版中文正文检测漏报风险 |

## 部署验证

1. `GET http://127.0.0.1:8080/health` 返回：

```json
{"service":"code-scalpel-api","status":"healthy"}
```

2. 查询数据库 `skills` 表，`project_profile_card` prompt 已刷新：

```text
strict_pos = 276
en_pos = 524
```

表示运行中的系统 skill 已包含“仅输出最终 Markdown 正文”和英文输出要求。

3. 前端目标页面：

```text
curl http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
HTTP 200
```

## 当前项目重新生成验证

手动调用：

```text
POST /api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card/regenerate
```

触发了两条 session：

| 语言 | Profile Job ID | Session ID | 结果 |
| --- | --- | --- | --- |
| zh | `36b9590b-63cd-4ff6-87f6-e975d5f9df77` | `4887b499-7f9c-4361-8e08-fcd372dd4862` | success |
| en | `67ee71c7-83b3-48bc-926a-a77705347e9b` | `192f1a71-7e62-4b27-baa0-3e1351e5f3bc` | success |

Profile Card 状态接口返回：

```json
{
  "status": "ready",
  "translation_status": "fresh",
  "zh_revision_id": "195e9fa7-620e-4f6b-b477-5c0f24e95590",
  "en_revision_id": "a232dc9b-877e-4925-8eb8-4ce872a3f0b8",
  "generated_at": "2026-05-22T18:17:25Z"
}
```

## 内容验证

数据库 current revision：

| 文件 | 版本 | 开头 | 坏前缀检查 |
| --- | --- | --- | --- |
| `profile-card.md` | 3 | `# Gin Web Framework 深度画像分析报告` | `好的` / `遵照您的指示` / `以下是根据` 均为 0 |
| `profile-card.en.md` | 3 | `# Project Profile: Gin Web Framework` | `好的` / `遵照您的指示` / `以下是根据` 均为 0 |

API 验证：

- `lang=zh` 返回 `profile-card.md` version 3，开头为中文正式标题，坏前缀均为 `false`。
- `lang=en` 返回 `profile-card.en.md` version 3，开头为英文正式标题和英文正文，坏前缀均为 `false`。

## 结论

本次修复已通过代码测试、Docker 部署、skill prompt 刷新、目标项目重新生成和内容级验证。目标页面的数据源已经更新为无对话式前缀的标准 Markdown 文档，英文版已恢复为英文正文。
