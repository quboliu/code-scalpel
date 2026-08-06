# 部署与验证

## 文档信息

- Task ID: 202605171200-capacity-discovery-scripts
- 日期: 2026-05-17

## §4.1 文件产出齐备

```bash
ls -la benchmarks/layer4_capacity/scripts/ benchmarks/layer4_capacity/config/
```

实际产出（9 个文件 + 目录）：

| 文件 | 大小 | 状态 |
| --- | --- | --- |
| `config/corpus.json` | 1481 B | ✅ |
| `config/criteria.json` | 1861 B | ✅ |
| `scripts/fetch-corpus.sh` | 1960 B（+x） | ✅ |
| `scripts/capacity_a_storage.js` | 4718 B | ✅ |
| `scripts/capacity_b_concurrency.js` | 4162 B | ✅ |
| `scripts/capacity_c_mixed.js` | 4843 B | ✅ |
| `scripts/capacity_d_soak.js` | 3663 B | ✅ |
| `scripts/detect-knee.py` | 6574 B（+x） | ✅ |
| `README.md` | — | ✅ |

## §4.2 语法校验

### Bash

```bash
bash -n benchmarks/layer4_capacity/scripts/fetch-corpus.sh
```

结果：✅ exit 0

### k6 / JavaScript

本机无 `k6`，降级 `node --check`（足以查 ES module + 语法）：

```bash
for f in benchmarks/layer4_capacity/scripts/capacity_*.js; do node --check "$f"; done
```

结果：✅ 4/4 全部通过

> 注：`node --check` 不识别 k6 特有 `import http from 'k6/http'` 的运行时语义，但能识别语法错误。完整的 k6 inspect 验证延到 γ 阶段（有 k6 的环境）。

### Python

```bash
python3 -m py_compile benchmarks/layer4_capacity/scripts/detect-knee.py
python3 benchmarks/layer4_capacity/scripts/detect-knee.py --help
```

结果：✅ 编译通过；`--help` 输出文档字符串 + 完整 argparse usage。

### JSON

```bash
for f in benchmarks/layer4_capacity/config/*.json; do python3 -m json.tool < "$f" > /dev/null; done
```

结果：✅ 2/2 全部合法

## §4.3 Makefile targets 可枚举

```bash
make -n capacity-A
make -n capacity-B LANGUAGE=go
make -n capacity-C
make -n capacity-D
make -n fetch-corpus
make -n detect-knee ARGS='--input x.csv --primary-col pending_jobs'
```

全部输出对应的实际命令，无 "missing target" 错误。`capacity-B` 缺 LANGUAGE 时输出 usage 提示并退码 2（设计预期）；`detect-knee` 缺 ARGS 同理。

## §4.4 Go 仓库回归保险

本任务不改 Go 代码，但跑一次 `go build ./...` 确认 .gitignore / 文件结构变化不破坏构建。

```bash
go build ./...
```

结果：✅ exit 0

## §4.5 .gitignore 已补

新增 3 项：
- `__pycache__/` —— 防止 `detect-knee.py` 编译副产物入库
- `*.pyc` —— 同上
- `.cache/corpus/` —— 防止 multi-GB 语料缓存被误 commit

## §4.6 验收项核对（对应 01-requirements §验收标准）

| 编号 | 验收项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 9 个脚本/配置文件全部产出 | ✅ | §4.1 |
| 2 | bash 语法 OK | ✅ | §4.2 |
| 3 | k6 语法 OK（node --check fallback） | ✅ | §4.2 |
| 4 | python 编译 OK | ✅ | §4.2 |
| 5 | JSON 合法 | ✅ | §4.2 |
| 6 | Makefile targets 可枚举 | ✅ | §4.3 |
| 7 | README 含完整 prereqs / env / 上手 | ✅ | 人工 review README.md |
| 8 | go build 不退化 | ✅ | §4.4 |

## §4.7 症状级验证（按 CLAUDE.md 调试纪律）

本任务的"症状"= 4 个剧本能在 docker-compose 跑起来 + Prometheus 看到对应指标增长 + 拐点脚本能从真实 CSV 算出合理拐点。**全部延到 γ 阶段**（真实跑测）。

本任务只做了**代码就绪 + 静态验证**，未做症状级验证。05-delivery 的"可发布"结论需相应保守表述：**可合入**，但**不能宣称该层"可用"**——可用判定在 γ。

## §4.8 阻塞点

无。
