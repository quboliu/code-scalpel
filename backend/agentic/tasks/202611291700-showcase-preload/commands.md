# 复核入口

在专用 VM 的仓库根目录运行下面的检查。测试账号和第三方密钥取自该实例的受限配置。

```bash
q=/home/admin/BUILD/projs/code-scalpel/verification/showcase-20261129
export CS_BUILD_ROOT=/home/admin/BUILD
PYTHONDONTWRITEBYTECODE=1 uv run --script scripts/showcase/preload.py --state-dir "$q"
PYTHONDONTWRITEBYTECODE=1 uv run --script scripts/showcase/preload.py --state-dir "$q" --phase verify
make deployment-path-test
make gate
./scripts/vm-deploy.sh ps
```

Studio 专项使用 `ST_API_URL`、`E2E_BASE_URL`、`ST_EMAIL`、`ST_PASSWORD` 与标准 Playwright Chromium。给它设置专用测试账号和当前实例地址。浏览器展示验收使用 `scripts/showcase/check-ui.cjs`，其登录账号为展示账号，两者独立。

上游源码测试在对应版本签出的根目录执行。

```bash
go test -count=1 -run '^(TestContextIsAborted|TestContextNext)$' -v .
go test -count=1 -run '^(TestUUID|TestFromBytes|TestRandomUUID)$' -v .
```

系统范式抽取的操作员恢复命令为 `code-scalpel admin retry-paradigm <exhausted-job-id>`。只有选定的最后一次任务已耗尽尝试次数时才会额外排入一个作业，旧任务和错误留在历史中。成功结果由 generation-worker 写入。后台自动重试次数沿用现有上限。
