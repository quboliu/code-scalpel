#!/bin/sh
set -e

CONFIG_PATH=/app/public/__cs-config.js

node > "$CONFIG_PATH" <<'NODE'
const config = {};

if (process.env.CS_API_URL) {
    config.apiUrl = process.env.CS_API_URL;
}

if (process.env.CS_HOCUSPOCUS_URL) {
    config.hocuspocusUrl = process.env.CS_HOCUSPOCUS_URL;
}

process.stdout.write(`window.__CS_RUNTIME_CONFIG__ = ${JSON.stringify(config)};\n`);
NODE

exec node server.js
