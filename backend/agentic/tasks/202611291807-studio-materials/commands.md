# Verification entry points

Use the authorized demo account and its existing private state receipt. Set SHOWCASE_STATE_DIR to that state directory, SHOWCASE_NODE_MODULES to the dependency-equipped frontend build directory, and PLAYWRIGHT_BROWSERS_PATH to the VM Chromium cache.

~~~bash
uv run --script scripts/showcase/preload.py --phase studio --state-dir "$SHOWCASE_STATE_DIR"
uv run --script scripts/showcase/preload.py --phase studio-reading --state-dir "$SHOWCASE_STATE_DIR"
uv run --script scripts/showcase/preload.py --phase verify --state-dir "$SHOWCASE_STATE_DIR"
node scripts/showcase/check-studio-reading.cjs
make deployment-path-test
make gate
~~~

Browser QA accepts SHOWCASE_EVIDENCE as an output directory. Use the capture command in scripts/showcase/README.md when refreshing the authorized source edition.
