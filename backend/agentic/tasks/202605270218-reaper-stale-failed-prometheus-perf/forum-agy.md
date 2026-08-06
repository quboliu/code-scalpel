I will start by checking our current permission grants to see what we are allowed to access and do in the workspace.
I will list the contents of the scratch directory to see if there is an existing project or related files.
I will view the `diff.patch` file located in the scratch directory to understand its contents and if it contains the target task or codebase.
I will run a command to list all files and directories in `/home/quboliu/.gemini/antigravity-cli/scratch` and its subdirectories to see if there are any other files or directories.
I will run a command to list the contents of the home directory `/home/quboliu` to see if there is a project repository or directory we need to set up.
I will run a command to list the contents of the `/home/quboliu/WorkSpace` directory to see what projects are stored there.
I will search the directories inside `/home/quboliu/WorkSpace` for the file `page.tsx` under a `codesets` directory, to identify which project matches the `diff.patch` file.
I will run `git status` in the identified project directory to see the current git state and if there are any pending changes.
I will list the contents of the untracked task directory `agentic/tasks/202605270218-reaper-stale-failed-prometheus-perf/` to see if there are task instructions.
I will view `01-requirements.md` to understand the goal and requirements of the task.
I will view `02-current-state.md` to see the current status of the database and processes.
I will view `03-design.md` to see the proposed design for the fix.
I will view `forum-brief.md` to see the summary or discussion about this task.
I will view `forum-agy.md` to see the details of the discussion from the agent perspective.
I will view `forum-codex.md` to see the details of the discussions or advice.
I will list the files in `pkg/queue` to check the current postgres_queue implementation files.
I will view the `pkg/queue/postgres_queue.go` file to locate `RecoverStaleJobs` and understand the exact current implementation.
I will check if there are matches for `RecoverStaleJobs` in the codebase.
I will search for `RecoverStaleJobs` with line numbers within the `pkg/worker` directory to avoid scanning the entire project.
I will view lines 250 to 300 of `pkg/worker/worker.go` to see how the recovery loop is implemented.
I will build the `pkg/queue` and `pkg/worker` packages to verify that the current code compiles successfully.
I will run `docker compose ps` to inspect the status of the running containers in our project.
I will list the root directory contents of the project to locate the docker compose configuration file.
I will list the contents of `deployments/` to see where the docker compose configuration is.
I will run `docker compose -f deployments/docker-compose.yml ps` to check the running containers configured in `deployments/docker-compose.yml`.
I will run the command to rebuild the worker image using docker compose to make sure the compiled Go changes are baked in.
I will recreate the 4 worker containers with the newly built image so the fix is live.
I will search the `deployments/docker-compose.yml` file for postgres configuration details to connect to the database.
I will check the available databases in the postgres container.
I will check the jobs in the `codescalpel` database to see if we can find the stuck prometheus job.
I will search the repository for `dangerously` to see if there is any script or code that utilizes the flag or keyword `--dangerously-skip-permissions`.
I will reset the stuck prometheus job in the PostgreSQL database to `pending` and clear its attempts/error columns, so the updated worker picks it up.
I will check the logs of the worker container to see if it successfully dequeues and starts processing the reset job.
I will search for `processNextJob` calls within the worker to see how the dequeue loop is driven.
I will view lines 500 to 550 of `pkg/worker/worker.go` to understand how the worker consumes jobs.
I will send a manual `pg_notify` to PostgreSQL to wake up the Go worker, since the direct SQL UPDATE bypasses the application-level notification.
I will check the worker container logs to see if it woke up and dequeued the job.
I will check the logs of the worker again to monitor the analysis progress of the Prometheus project.
I will check the resource utilization of the running containers to see if the Go worker is actively analyzing.
I will query the database again to see if the job status or progress has changed.
I will search the Go analyzer code for progress updates to identify what the progress percentage represents.
