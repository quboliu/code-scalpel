# Knowledge Generation Observability Phase 1 Requirements

## Background

Generation execution now runs on a dedicated worker and can call DeepSeek successfully. However, the current observability layer is still analysis-centric:

- summary cards only reflect projects and analysis jobs
- metrics only cover API and analysis workers
- worker pool views only cover language analysis pools
- there is no generation backlog, success/failure, or generation worker status in the dashboard

This creates an operational blind spot for the mainline generation flow.

## Goals

- add Prometheus metrics for generation run execution
- expose generation run/artifact counts in the observability API
- surface generation worker health in the dashboard
- show generation-specific metrics and recent run distribution in the dashboard

## Non-Goals

- full tracing
- distributed queue telemetry
- Grafana dashboard authoring
- alerting rules
- artifact quality scoring

## Inputs

- `generation_runs`
- `generation_artifacts`
- current generation worker mode
- current Prometheus deployment

## Outputs

- generation execution metrics
- observability API response extended with generation summary/section data
- observability UI showing generation status, metrics, and worker state

## Constraints

- no schema migration
- keep current observability route contract additive
- preserve existing analysis observability views

## Risks

- dashboard response shape changes could break the frontend if not updated consistently
- metric naming inconsistency could create confusion with analysis worker metrics
- dashboard could become noisy if generation data is mixed poorly with analysis data

## Risk Controls

- add generation fields additively rather than reusing analysis fields ambiguously
- use consistent `codescalpel_generation_*` metric names
- group generation data into dedicated summary and sections

## Acceptance Criteria

1. Generation worker exports Prometheus metrics for run execution progress and outcomes.
2. Observability API includes generation run summary and recent generation runs.
3. Observability dashboard shows generation summary cards and generation worker health.
4. Dashboard surfaces generation backlog/in-progress/failure information without removing analysis observability.
