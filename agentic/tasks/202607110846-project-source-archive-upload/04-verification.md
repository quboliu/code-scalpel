# 04 部署与验证

## 构建与质量门

- 后端：`go test ./pkg/api/upload/`（4 用例：authz 项目不存在/非 owner、handler 非 zip/缺字段）+ `go test ./pkg/api/project/` 绿；gofmt 修正后 `make gate` 全绿。
- 前端：`npm run check` 绿（121 文件 / 624 测试）。
- 双栈 `docker compose build + up -d` 热更两轮（第二轮含 analysis_status 修复）。

## 症状级验证（全新账号 × 真实栈）

| # | 场景 | 结果 |
| --- | --- | --- |
| ① | API 直传新端点（curl -F file=@mini-redis.zip） | `{"success":true,"object_key":"projects/<id>/source.zip"}` |
| ② | 浏览器全程（注册→建 rust 项目→详情页上传卡→拖 ZIP） | 上传卡出现、上传自动触发分析、切「Analyzing source code…」进度态 |
| ③ | 分析完成推进 | 自动切出进度态 → Profile 空态（Generate Profile / Space 解锁），项目 125 实体 / 24 文件 |
| ④ | e2e 钉子 `e2e/golden-path.spec.ts` | 13.2s 一次通过（注册→创建→上传→分析完成全链，真实 rust worker，无 LLM 依赖） |

## 过程中揪出的第二个真缺陷（一并根治）

浏览器首轮验证「上传后 UI 卡在上传态」——取证（psql jobs 表）发现上传与分析其实全部 success，但 `GET /projects/:id` 的 `analysis_status` 恒为 `none`：**详情端点只回裸模型（ToResponse 空 metadata），从不聚合 job 元数据**（列表端点聚合、详情不聚合；此前无 UI 消费详情页该字段故未暴露）。根治：`Service.GetItemByID`（复用 loadProjectListMetadata）+ handler 改 `ToResponseWithMetadata`。修复后详情返回 `analyzed / 125 entities / 24 files`。

另外对齐前端状态枚举：后端实际是 `none/analyzing/analyzed/failed`（非猜测的 pending/processing/completed），轮询与显隐条件已按真值改写。

## 结论

验收标准全部满足。Golden Path「注册 → 创建 → 上传 → 分析 → Profile 入口」在真实栈上端到端打通，console 0 错误。
