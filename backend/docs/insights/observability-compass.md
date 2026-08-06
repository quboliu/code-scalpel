# Observability Compass

## Identity

- Date: 2026-03-09
- Scope: Code Scalpel platform CLI upload and analysis pipeline
- Trigger: Real-world investigation of analysis jobs stalling around 70%
- Goal: Build an end-to-end observability design grounded in the actual bottlenecks seen in production-like runs

## Executive Summary

The current platform already exposes basic health and Prometheus endpoints, but the most expensive path in the system is still too opaque:

- source upload
- ZIP extraction
- language analysis
- IR generation
- Neo4j graph cleanup and graph write
- job completion

The 70% stall investigation showed that the primary failure mode was not "worker crashed", but "job is still alive while a heavy graph stage is invisible". This observability plan makes that class of issue diagnosable within minutes.

The design principle is simple:

- every job must be observable by stage
- every slow stage must have both metrics and structured logs
- every batch-oriented graph write must expose throughput, latency, and backlog
- every operator-facing dashboard must answer "where is the time going?" without reading source code

## System Map

The observable pipeline should be treated as these stages:

1. Auth and project creation
2. Upload URL generation
3. Object upload to S3/MinIO
4. Upload confirmation
5. Job enqueue
6. Worker dequeue
7. Source download
8. ZIP extraction
9. Source root resolution
10. Package loading
11. SSA / semantic analysis
12. IR collection
13. Graph clear
14. Graph node write
15. Graph edge write
16. Job finalize

## Design Goals

- Make stalled jobs distinguishable from slow but healthy jobs
- Make stage-level latency visible for every analysis run
- Make Neo4j ingestion cost measurable by batch, relationship type, and transaction duration
- Make queue pressure, retry churn, and failed job patterns visible without database inspection
- Preserve enough per-job detail for debugging without turning logs into an unsearchable dump

## Signal Model

### 1. Metrics

Metrics should be the first-line signal for dashboards and alerts.

#### Job lifecycle metrics

- `codescalpel_job_total{language,status}`
  - Count jobs created, succeeded, failed, timed out
- `codescalpel_job_in_progress{language}`
  - Current in-flight job count
- `codescalpel_job_retry_total{language}`
  - Retry count by language
- `codescalpel_job_duration_seconds{language,status}`
  - End-to-end job duration histogram
- `codescalpel_job_stage_duration_seconds{language,stage,status}`
  - Stage duration histogram
- `codescalpel_job_stage_progress_percent{language,stage}`
  - Last observed progress gauge per stage

#### Upload metrics

- `codescalpel_upload_url_generation_seconds`
- `codescalpel_upload_confirm_seconds`
- `codescalpel_upload_object_bytes_total`
- `codescalpel_upload_total{status}`

#### Source preparation metrics

- `codescalpel_source_download_seconds`
- `codescalpel_zip_extract_seconds`
- `codescalpel_zip_entry_total`
- `codescalpel_zip_uncompressed_bytes_total`
- `codescalpel_source_root_resolution_total{mode}`
  - Examples:
  - `module_root`
  - `zip_wrapper_descend`
  - `goroot_src`

#### Analysis metrics

- `codescalpel_package_load_seconds{language}`
- `codescalpel_analysis_seconds{language}`
- `codescalpel_ir_nodes_total{language}`
- `codescalpel_ir_edges_total{language}`
- `codescalpel_analysis_package_total{language}`
- `codescalpel_analysis_errors_total{language,kind}`

#### Graph ingestion metrics

- `codescalpel_graph_clear_batches_total`
- `codescalpel_graph_clear_seconds`
- `codescalpel_graph_write_batches_total{kind}`
  - `kind=node|edge`
- `codescalpel_graph_write_batch_seconds{kind}`
- `codescalpel_graph_rows_written_total{kind}`
- `codescalpel_graph_relationship_rows_total{rel_type}`
- `codescalpel_graph_write_stage_progress{stage}`
- `codescalpel_neo4j_write_transaction_seconds{stage}`

#### Queue metrics

- `codescalpel_queue_pending_jobs{language}`
- `codescalpel_queue_dequeue_seconds{language}`
- `codescalpel_queue_stale_recovery_total`
- `codescalpel_queue_job_lock_heartbeat_seconds`

#### Infrastructure metrics

- `codescalpel_postgres_query_seconds{operation}`
- `codescalpel_neo4j_active_transactions`
- `codescalpel_neo4j_long_transactions`
- `codescalpel_s3_operation_seconds{operation}`
- `codescalpel_s3_transfer_bytes_total{direction}`

### 2. Structured Logs

Logs should explain what a specific job is doing right now.

Every log line emitted from worker paths should carry:

- `job_id`
- `project_id`
- `language`
- `attempt`
- `stage`
- `component`

Recommended stage log events:

- `job_dequeued`
- `source_download_started`
- `source_download_completed`
- `zip_extract_completed`
- `source_root_resolved`
- `package_load_started`
- `package_load_completed`
- `analysis_started`
- `analysis_completed`
- `graph_clear_batch_completed`
- `graph_nodes_batch_completed`
- `graph_edges_batch_completed`
- `job_completed`
- `job_failed`

Recommended fields for graph batch logs:

- `stage`
- `batch_index`
- `batch_total`
- `rows`
- `rel_type` when applicable
- `elapsed_ms`
- `tx_elapsed_ms`

Example:

```json
{
  "msg": "graph edge batch completed",
  "job_id": "75657bc2-d714-4d18-8f8e-ed72213ea32b",
  "project_id": "b0a46fe7-efe2-4c49-bd0c-5c161643610b",
  "stage": "graph_edges",
  "rel_type": "CALLS",
  "batch_index": 18,
  "batch_total": 220,
  "rows": 1000,
  "elapsed_ms": 143
}
```

### 3. Tracing

Tracing should answer "which stage consumed the wall clock time for this job?"

A single job should map to one root trace:

- `analysis_job`

Child spans:

- `enqueue_job`
- `dequeue_job`
- `download_source`
- `extract_zip`
- `resolve_source_root`
- `load_packages`
- `build_semantic_model`
- `collect_ir`
- `graph_clear`
- `graph_write_nodes`
- `graph_write_edges`
- `mark_job_success`

Batch-level child spans under graph write:

- `graph_clear_batch`
- `graph_node_batch`
- `graph_edge_batch`

Useful span attributes:

- `job.id`
- `project.id`
- `analysis.language`
- `analysis.node_count`
- `analysis.edge_count`
- `graph.rel_type`
- `graph.batch_index`
- `graph.batch_size`

## Progress Semantics

Progress should become stage-aware rather than a fixed magic number map.

Recommended progress contract:

- `0-9`: queued
- `10-19`: source download
- `20-29`: ZIP extraction and source root resolution
- `30-69`: language analysis and IR generation
- `70-72`: graph clear
- `73-84`: graph node write
- `85-99`: graph edge write
- `100`: finalize

This avoids the current problem where "70%" means both "healthy long-running graph ingest" and "maybe stuck forever".

## Dashboards

### Dashboard A: Job Overview

Primary audience:

- operators
- backend developers

Panels:

- Job throughput by status
- In-flight jobs by language
- Retry rate by language
- P50/P95 end-to-end job duration
- Queue backlog over time
- Stage duration stacked view

### Dashboard B: Analysis Pipeline

Primary audience:

- language analyzer developers

Panels:

- Source download latency
- ZIP extraction latency
- Source root resolution mode breakdown
- Package load latency
- Analysis latency
- IR nodes and edges per job
- Analysis failures by error kind

### Dashboard C: Graph Ingest

Primary audience:

- graph platform owners

Panels:

- Graph clear duration
- Node batch latency histogram
- Edge batch latency histogram
- Rows written per second
- Relationship type distribution
- Active Neo4j transactions
- Long-running Neo4j transactions
- Neo4j write time by stage

### Dashboard D: Infrastructure

Primary audience:

- SRE / platform maintainers

Panels:

- Postgres slow query count
- Postgres connection pressure
- MinIO request latency
- MinIO transfer bandwidth
- Neo4j CPU and heap
- Neo4j page cache / GC
- Worker container CPU and memory

## Alerts

### Critical alerts

- Job stuck in same stage for more than 10 minutes
- Neo4j transaction exceeds 5 minutes
- Queue backlog exceeds threshold for more than 15 minutes
- Job failure rate spikes above baseline

### Warning alerts

- Graph edge batch P95 latency exceeds baseline
- Source extraction time spikes
- Retry count increases for a single project
- Worker heartbeat continues but progress does not change

### Suggested alert expressions

- `job_stage_progress unchanged for N minutes while job status=processing`
- `neo4j_active_transaction_duration_seconds > 300`
- `histogram_quantile(0.95, graph_write_batch_seconds_bucket{kind="edge"}) > threshold`
- `queue_pending_jobs{language="go"} > threshold`

## Data Retention

- Metrics:
  - high-resolution 7-14 days
  - downsampled 30-90 days
- Logs:
  - structured worker/server logs 14-30 days
  - failure and slow-job samples 90 days
- Traces:
  - full retention for failed jobs
  - sampled retention for success jobs

## Implementation Plan

### Phase 1: Fast value

- Add stage-aware worker logs
- Add graph batch metrics
- Add job stage progress metrics
- Add dashboard panels for queue, stage latency, and Neo4j write

### Phase 2: Deep diagnosis

- Add OpenTelemetry tracing
- Add per-batch Neo4j spans
- Add job-to-trace correlation in logs

### Phase 3: Operational maturity

- Add SLOs for upload, analysis, and graph availability
- Add alert routing by subsystem
- Add automatic runbook links from alerts to dashboards and log queries

## Runbook Queries

### Find stuck jobs

```sql
select id, project_id, status, progress, attempts, updated_at, error_message
from jobs
where status = 'processing'
order by updated_at asc;
```

### Inspect active Neo4j writes

```cypher
SHOW TRANSACTIONS
YIELD transactionId, elapsedTime, status, currentQuery
RETURN transactionId, elapsedTime, status, currentQuery
ORDER BY elapsedTime DESC;
```

### Check queue backlog

```sql
select language, status, count(*)
from jobs
group by language, status
order by language, status;
```

## Recommended Code Hooks

Add instrumentation to these files first:

- [pkg/worker/worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go)
- [pkg/graph/neo4j/writer.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/writer.go)
- [pkg/queue/postgres_queue.go](/home/quboliu/WorkSpace/code-scalpel/pkg/queue/postgres_queue.go)
- [pkg/storage/s3/client.go](/home/quboliu/WorkSpace/code-scalpel/pkg/storage/s3/client.go)
- [pkg/analyzer/golang/loader.go](/home/quboliu/WorkSpace/code-scalpel/pkg/analyzer/golang/loader.go)
- [pkg/metrics/metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)

## Why This Plan Matches Reality

This plan is not generic observability boilerplate. It is based on the failures observed in the live run:

- CLI contract drift caused platform commands to fail before reaching the server
- presigned upload URL generation failed because public and internal storage endpoints were conflated
- Go ZIP root detection failed on real archive layout
- worker toolchain compatibility blocked analysis on newer Go source trees
- Neo4j write strategy caused long-running graph transactions and visible 70% stalls

The observability model is therefore centered on the exact points where the system has already proven it can go wrong.
