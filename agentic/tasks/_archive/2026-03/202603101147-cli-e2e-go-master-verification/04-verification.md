# CLI E2E Go Master Verification - Verification

## Verification date

- 2026-03-10

## Execution environment

- local API health check returned healthy
- local archive used: `/home/quboliu/Downloads/go-master.zip`
- local machine did not have `go` installed
- CLI was therefore executed through the repo-provided container build from `deployments/docker/Dockerfile.cli`

## Commands executed

### 1. Health check

- `curl -s http://localhost:8080/health`

Result:

- `{"service":"code-scalpel-api","status":"healthy"}`

### 2. CLI container build

- `docker build -f deployments/docker/Dockerfile.cli -t code-scalpel-cli:local .`

Result:

- passed

### 3. Authentication

- `docker run ... code-scalpel-cli:local auth login --email admin@codescalpel.local --password 'Admin123456!' --json`
- `docker run ... code-scalpel-cli:local auth me --json`

Result:

- login succeeded
- authenticated user:
  - id: `7db76583-baf8-4a3d-9263-dec367da9fab`
  - email: `admin@codescalpel.local`
  - display_name: `Platform Admin`

### 4. Project creation

- `docker run ... code-scalpel-cli:local projects create --name 'go-master-cli-e2e-20260310-111602' --description 'CLI end-to-end verification for go master archive' --visibility private --source-type zip_upload --language go --json`

Result:

- project created successfully
- project id: `38bbdaeb-491f-4292-9933-813566959cf0`

### 5. ZIP upload

- `docker run ... code-scalpel-cli:local projects upload 38bbdaeb-491f-4292-9933-813566959cf0 --file /downloads/go-master.zip --json`

Result:

- upload succeeded
- object key: `projects/38bbdaeb-491f-4292-9933-813566959cf0/source.zip`

### 6. Analysis trigger and wait

- `docker run ... code-scalpel-cli:local projects analyze 38bbdaeb-491f-4292-9933-813566959cf0 --language go --wait --poll-interval 10s --json`

Observed job progression:

- pending 0%
- processing 30%
- processing 83%
- processing 98%
- success 100%

Final result:

- job id: `05dfe368-6186-4ec8-bf89-af3f7fa93971`
- status: `success`
- attempts: `1`
- started_at: `2026-03-10T15:16:16Z`
- completed_at: `2026-03-10T15:18:14Z`
- commit_hash/source fingerprint: `01fc85c1c2b7f426ad124a884c9e14ef:40749407`

### 7. Job inspection

- `docker run ... code-scalpel-cli:local projects jobs 38bbdaeb-491f-4292-9933-813566959cf0 --json`
- `docker run ... code-scalpel-cli:local jobs get 05dfe368-6186-4ec8-bf89-af3f7fa93971 --json`

Result:

- job list returned the successful analysis job
- job detail returned the same successful terminal state

### 8. Graph inspection

- `docker run ... code-scalpel-cli:local projects graph 38bbdaeb-491f-4292-9933-813566959cf0 --output /out/go-master-graph.json`
- `jq '{total_nodes,total_edges,node_count:(.nodes|length),edge_count:(.edges|length)}' .tmp/e2e/go-master-graph.json`

Result:

- graph output written successfully
- graph summary:
  - total_nodes: `500`
  - total_edges: `693`
  - node_count: `500`
  - edge_count: `693`

### 9. File tree inspection

- `docker run ... code-scalpel-cli:local projects files tree 38bbdaeb-491f-4292-9933-813566959cf0 --output /out/go-master-tree.json`
- `jq '{total_files,total_dirs,root_name:.root.name,root_path:.root.path}' .tmp/e2e/go-master-tree.json`

Result:

- file tree output written successfully
- tree summary:
  - total_files: `15023`
  - total_dirs: `1674`

### 10. File content inspection

- `docker run ... code-scalpel-cli:local projects files content 38bbdaeb-491f-4292-9933-813566959cf0 --path README.md --json`

Result:

- file content fetch succeeded
- `README.md` returned:
  - extension: `.md`
  - encoding: `utf-8`
  - size: `1454`
  - line_count: `43`
  - truncated: `false`
  - is_binary: `false`

### 11. Unchanged-source guard follow-up

- `docker run ... code-scalpel-cli:local projects analyze 38bbdaeb-491f-4292-9933-813566959cf0 --language go`

Result:

- failed with:
  - `Error: api error (409): Source archive unchanged`

Interpretation:

- backend unchanged-source protection is active
- current CLI does not expose a force/confirm retry path for this case

## Verification conclusion

- The main CLI path works end to end for login, project creation, ZIP upload, analysis, jobs, graph, file tree, and file content.
- A real CLI capability gap exists for re-running analysis after unchanged-source detection.
