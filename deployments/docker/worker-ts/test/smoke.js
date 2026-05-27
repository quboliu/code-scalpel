const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const protobuf = require("protobufjs");

const workerRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workerRoot, "../../..");
const protoPath = path.join(repoRoot, "proto/ir/v1/analysis.proto");
const fixture = path.join(workerRoot, "testdata/calls");
const dist = path.join(workerRoot, "dist/index.js");

const root = new protobuf.Root();
const protobufRoot = path.dirname(require.resolve("protobufjs/package.json"));
root.resolvePath = (origin, target) => {
  if (target.startsWith("google/protobuf/")) {
    return path.join(protobufRoot, target);
  }
  return path.resolve(path.dirname(origin), target);
};
root.loadSync(protoPath, { keepCase: false }).resolveAll();

const bytes = execFileSync(process.execPath, [dist, "--source", fixture, "--emit", "proto"], {
  env: { ...process.env, TS_WORKER_PROTO: protoPath },
});

if (!bytes.length) {
  throw new Error("worker stdout is empty");
}

const AnalysisResult = root.lookupType("codescalpel.ir.v1.AnalysisResult");
const decoded = AnalysisResult.toObject(AnalysisResult.decode(bytes), { enums: String, longs: Number });
const nodes = decoded.nodes || [];
const edges = decoded.edges || [];

if (nodes.length < 2) {
  throw new Error(`expected at least 2 nodes, got ${nodes.length}`);
}
const calls = edges.filter((edge) => edge.type === "EDGE_TYPE_CALLS");
if (calls.length < 1) {
  fs.writeFileSync(path.join(workerRoot, "testdata/calls/out.pb"), bytes);
  throw new Error(`expected at least 1 CALLS edge, got ${calls.length}`);
}
