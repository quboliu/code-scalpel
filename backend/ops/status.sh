#!/usr/bin/env bash
#
# status.sh —— 部署健康总览（一眼看全栈状态）
# =============================================================================
# 汇总：容器状态、postgres 项目数、neo4j 节点总数、分析 job 队列概况、数据目录磁盘占用。
# 日常开机第一条命令。无参数。
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

echo "===== 容器状态 ====="
docker ps --format '{{.Names}}\t{{.Status}}' | grep codescalpel | sort || echo "（无 codescalpel 容器）"

echo ""
echo "===== 数据 ====="
if docker ps --format '{{.Names}}' | grep -q "^$PG_CONTAINER$"; then
  echo "项目数（按语言）："
  pgx "select language, count(*) from projects group by language order by language;" 2>/dev/null || echo "  postgres 查询失败"
else
  echo "  postgres 未运行"
fi
if docker ps --format '{{.Names}}' | grep -q "^$NEO4J_CONTAINER$"; then
  nodes=$(cypher "MATCH (n) RETURN count(n) AS c;" 2>/dev/null | tail -1)
  echo "Neo4j 节点总数：$nodes"
else
  echo "  neo4j 未运行"
fi

echo ""
echo "===== 分析 job 队列 ====="
if docker ps --format '{{.Names}}' | grep -q "^$PG_CONTAINER$"; then
  pgx "select status, count(*) from jobs group by status order by status;" 2>/dev/null || echo "  查询失败"
fi

echo ""
echo "===== 数据目录磁盘占用：$DATA_DIR ====="
docker run --rm -v "$DATA_DIR:/data" alpine sh -c 'du -sh /data/* 2>/dev/null' | sort -k2 || echo "  无法读取数据目录"
