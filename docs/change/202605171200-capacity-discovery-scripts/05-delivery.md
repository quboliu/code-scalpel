# 交付总结与闭环

## 文档信息

- Task ID: 202605171200-capacity-discovery-scripts
- 日期: 2026-05-17
- 级别: A 级

## 变更说明

### 改了什么

新增 Layer 4 容量发现的完整测试工装，包括 4 个 k6 剧本、语料下载、拐点检测、配置、文档、Makefile 入口，落到 `benchmarks/layer4_capacity/`。

### 为什么这么改

v2 设计（`202605171045-capacity-discovery-design`）§3.7 把实施清单给齐了；α 任务做了观测打底；β（本任务）把剩余的测试工装做完，让 γ 阶段可以直接跑剧本回答业务问题（"最大上传项目数" / "最大并发 KG 分析数"）。

### 改动了哪些文件

新增（11 个）：

- `benchmarks/layer4_capacity/README.md`
- `benchmarks/layer4_capacity/config/corpus.json`
- `benchmarks/layer4_capacity/config/criteria.json`
- `benchmarks/layer4_capacity/scripts/fetch-corpus.sh`（+x）
- `benchmarks/layer4_capacity/scripts/capacity_a_storage.js`
- `benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js`
- `benchmarks/layer4_capacity/scripts/capacity_c_mixed.js`
- `benchmarks/layer4_capacity/scripts/capacity_d_soak.js`
- `benchmarks/layer4_capacity/scripts/detect-knee.py`（+x）
- `docs/change/202605171200-capacity-discovery-scripts/01..05.md` + `commands.md`

修改（2 个）：

- `Makefile`：新增 6 个 targets（`fetch-corpus` / `capacity-A/B/C/D` / `detect-knee`）
- `.gitignore`：补 `__pycache__/` / `*.pyc` / `.cache/corpus/`

### 配置变更

无运行时配置变更。`config/corpus.json` 和 `config/criteria.json` 是本任务自带的离线配置，不影响 server。

### 接口变更

无。剧本调用的都是 v1 已有的 API（`/upload-url` / `/upload-complete` / `/analyze` / `/projects` / `/graph/catalog`）。

### 回滚预案

`git revert <commit>` 即可。纯加法 + 微小 .gitignore + Makefile 末尾追加。

## 闭环验收

### 需求是否完成

✅ 完成（代码就绪 + 静态验证）。
⚠️ 症状级验证（剧本在真实环境跑通）延到 γ。

### 验收项逐条检查

| 编号 | 验收项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 9 个脚本/配置文件全部产出 | ✅ | 04-verification §4.1 |
| 2 | bash 语法 | ✅ | §4.2 |
| 3 | k6 语法（node --check fallback） | ✅ | §4.2 |
| 4 | python 编译 | ✅ | §4.2 |
| 5 | JSON 合法 | ✅ | §4.2 |
| 6 | Makefile 可枚举 | ✅ | §4.3 |
| 7 | README 完整 | ✅ | 人工 review |
| 8 | go build 不退化 | ✅ | §4.4 |

### 验证证据

- 各脚本 lint 输出（§4.2-4.4）
- Makefile `make -n` 各 target 输出（§4.3）
- 静态产物列表 `ls -la` 截图（§4.1）

### 遗留问题

1. **症状级验证未做**——4 剧本端到端跑测延到 γ
2. **PROJECT_IDS 手工准备**——γ 可加 `setup-projects.sh` 自动批建
3. **30% 拐点阈值是初始猜测**——首次跑测必须校准
4. **k6 在本机未安装**——γ 第一步要先装 k6
5. **node --check 不验证 k6 运行时语义**——γ 第二步用 `k6 inspect` 完整校验

### 上线建议

可合入 main。**但 Layer 4 不应宣告"可用"**——可用判定在 γ 阶段（真实跑剧本，看到 Grafana panel 701 数据增长、拐点脚本能算出拐点）。

### 后续待办

按优先级：

1. **P0 — γ 启动**：开 `202605171XYZ-capacity-discovery-baseline-run`，先 smoke run 4 剧本 5 分钟版，再正式跑
2. **P0** — 安装 k6（`brew install k6` / `apt install k6`）
3. **P1** — 写 `setup-projects.sh` 批建 PROJECT_IDS
4. **P1** — 校准 `criteria.json` 的 `knee_detection.second_diff_pct`
5. **P2** — 把容量发现纳入周度回归（与 v1 bench-regression 互补）
6. **P3** — 排查 α 任务遗留的 `pkg/agent` flaky test
