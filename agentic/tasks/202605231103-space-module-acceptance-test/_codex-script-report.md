## 改动文件
- `scripts/space-acceptance-test.sh`：963 行

## 静态检查
- shellcheck：`skipped`（当前环境未检测到 `shellcheck` 命令）
- bash -n：`0`

## 风险或异常
- `require_codeset()` 已兼容 `POST /codesets`，但会在该接口不可用时回退到 `POST /projects`（项目系统当前代码中主要是 `projects`）。
- `test_create_drawio_empty()` 按你的要求校验 `GET /content` 内容非空且不为 `undefined`，若你当前后端对空 `.drawio` 返回空字符串则会作为失败项。
