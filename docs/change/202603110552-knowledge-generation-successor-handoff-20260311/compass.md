# Knowledge Generation Successor Handoff Compass

## 1. Overall Goal

The current program goal is:

**turn the repository-analysis platform into a usable knowledge-generation workspace with grounded evidence, revision workflow, execution visibility, and a cleaner Studio operator experience.**

This is not a generic “agent research” effort. It is a product-and-runtime evolution of a working code-intelligence stack.

## 2. What The System Already Is

The current validated mainline is:

`Studio -> generation run -> generation-worker -> orchestrator -> retrieval evidence -> DeepSeek single completion or deterministic fallback -> artifact -> report -> feedback/revision -> Studio visibility`

The system is currently:

- a working provider-backed generation pipeline
- evidence-aware
- revision-capable
- report-producing
- operationally visible

The system is **not yet**:

- a multi-turn agent runtime
- a tool-calling planner/executor loop
- a multi-pass self-critique workflow

## 3. What Has Been Completed

### Core Generation Mainline

Already completed in prior phases:

- template API and template UI
- generation run API
- Studio run creation
- generation worker execution
- DeepSeek provider path
- artifact persistence
- generation observability
- cancel and retry controls

### Artifact Lifecycle

Already completed:

- artifact feedback
- artifact revision run creation
- artifact lineage persistence through `parent_artifact_id` and `version_no`

### Delivery and Auditability

Already completed:

- artifact download
- generation report download
- generation report data-source summary

### Evidence Grounding

Already completed:

- retrieval evidence from source ZIP / object storage
- persisted retrieval bundle and source file excerpts
- evidence coverage in generation report

### Runtime Visibility

Already completed:

- workflow-step persistence in `generation_runs.context_plan`
- workflow-step rendering in artifact report
- workflow visibility added to Studio

### Frontend and Deployment

Already completed:

- Studio UX refactor from long-scroll page into a more task-oriented workspace
- remote login/API base fix for LAN access
- Docker packaging optimization for server / worker / frontend

## 4. Current Runtime Facts

### Local Access

- frontend: `http://192.168.66.4:3000/login`
- local login: `http://localhost:3000/login`
- default account: `admin@codescalpel.local`
- default password: `Admin123456!`

### Default End-to-End Input

- `/home/quboliu/Downloads/go-master.zip`

This should remain the default smoke-test source input unless a future phase explicitly replaces it.

### Main Validation Project

- project id: `1a260ad5-d9cf-4da3-bd17-1e792009d7e2`
- project name: `go-master-e2e-20260311-033442`
- Studio page:
  - `http://192.168.66.4:3000/projects/1a260ad5-d9cf-4da3-bd17-1e792009d7e2/studio`

### Important Verified Runs and Artifacts

Retrieval evidence phase:

- successful evidence-grounded run:
  - run `db2abfd0-e57b-44d1-b7f1-d524d45b9e15`
  - artifact `1f378ebf-f0dc-49f5-b5a7-6615c7262faa`

Workflow steps phase:

- deterministic verification:
  - run `f1c4c1ab-2d53-4f66-aa47-a97e854d7228`
  - artifact `fe91ed6e-7b2f-49ce-8b22-04d6be837828`
- DeepSeek verification:
  - run `e1e0861b-00bb-4cd8-b230-5f8cf482f5a3`
  - artifact `ae37ca60-f3c7-47b3-a7b1-afd10034382b`

Feedback / revision phase:

- revision run:
  - run `6a73baa0-3506-410b-b058-24fd981a81ad`
- revision artifact:
  - artifact `e700de54-831d-4f98-ae77-275c4edec1fe`
- revision parent:
  - `11887fe5-2e18-40ff-bda4-71947576d172`

## 5. Where The Code Concentrates

Backend generation path:

- `pkg/api/generation/`
- `pkg/generation/`
- `pkg/api/artifact/`
- `cmd/worker/main.go`
- `deployments/docker-compose.yml`

Frontend Studio path:

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

## 6. Most Important Recently Added Phases

These are the highest-signal handoff docs to read first:

1. `docs/change/202603110552-knowledge-generation-artifact-feedback-phase1/06-closure.md`
2. `docs/change/202603110552-artifact-delivery-and-generation-report-phase1/06-closure.md`
3. `docs/change/202603110552-knowledge-generation-retrieval-evidence-phase1/06-closure.md`
4. `docs/change/202603110552-knowledge-generation-workflow-steps-phase1/06-closure.md`
5. `docs/change/202603110323-knowledge-generation-studio-workflow-visibility-phase1/06-closure.md`
6. `docs/change/202603110552-build-packaging-optimization-phase1/06-closure.md`

For direction-setting context:

- `docs/change/202603110552-knowledge-generation-agent-evolution-compass/compass.md`

## 7. What The Next Successor Should Do

The most logical next task is:

**`202603110323-knowledge-generation-studio-lineage-phase1`**

Reason:

- workflow visibility now exists
- feedback/revision already exist
- the next UX gap is artifact lineage and revision-chain readability

Recommended scope:

- show parent/child artifact lineage more clearly in Studio
- make revision history navigable without scanning the flat artifact list
- connect lineage with workflow and feedback context

## 8. What Should Not Be Done Next

Do not jump directly to:

- full agent orchestration
- open-ended tool calling
- planner/executor runtime

Reason:

- the product surface is still consolidating around evidence, lineage, and Studio clarity
- the current runtime is now understandable and debuggable; destabilizing it early would be premature

## 9. Operational Cautions

- `generation-worker` and `server` must keep object storage config aligned; retrieval depends on it
- DeepSeek latency can dominate `generate_artifact`; this is now visible through workflow steps
- the repo has a dirty worktree with uncommitted local changes; do not assume `git status` is clean
- multiple recent phases are present as untracked doc directories and modified files in the current workspace

## 10. Handoff Summary

The program has moved from:

- “can we generate one artifact?”

to:

- “can we generate grounded artifacts, revise them, explain how they were produced, and let operators understand the execution flow in Studio?”

That mainline is now working locally.

The successor should continue from the product/runtime consolidation layer, not restart from infrastructure basics.
