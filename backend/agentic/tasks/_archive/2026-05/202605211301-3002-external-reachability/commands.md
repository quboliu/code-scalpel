# 命令与工具记录

## 文档信息

- Task ID: 202605211301-3002-external-reachability
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取诊断流程 | ✅ 已读取 |
| 2 | `date +%Y%m%d%H%M && date +%F` | 获取 task-id 时间戳与日期 | ✅ 输出 `202605211301` 与 `2026-05-21` |
| 3 | `ip -br addr` | 查看 VM 网卡地址 | ✅ `enp0s1` 为 `192.168.67.3/24` |
| 4 | `ss -ltnp | rg ':3002\|State\|LISTEN'` | 查看 3002 监听状态 | ✅ `0.0.0.0:3002` 正在监听 |
| 5 | `pgrep -af "next dev\|npm run dev\|node .*next"` | 查看 Next dev 进程 | ✅ 3002 dev server 正在运行 |
| 6 | `curl -4 -I --max-time 5 http://127.0.0.1:3002/ && curl -4 -I --max-time 5 http://192.168.67.3:3002/` | 分别验证 loopback 与 VM 私网 IP | ✅ 两者均返回 200 |
| 7 | `ip route` | 查看 VM 路由 | ✅ 默认网关为 `192.168.67.1`，本地网段为 `192.168.67.0/24` |
| 8 | `sudo -n ufw status` | 尝试查看防火墙状态 | ⚠️ 需要 sudo 密码，无法读取 |
| 9 | `sudo -n iptables -S INPUT` | 尝试查看 iptables INPUT 规则 | ⚠️ 需要 sudo 密码，无法读取 |
| 10 | `nft list ruleset` | 尝试查看 nftables 规则 | ⚠️ 当前环境无 `nft` 命令 |
| 11 | `hostname -I` | 查看本机所有 IP | ✅ 包含 `192.168.67.3` |
| 12 | `ip neigh show dev enp0s1` | 查看网关邻居状态 | ✅ `192.168.67.1` 可达 |
| 13 | `curl -4 -I --max-time 5 http://192.168.67.3:3002/codesets` | 验证 `/codesets` 通过 VM 私网 IP 可访问 | ✅ 返回 200 |

