// layout-forcemap smoke 测试：跑两个社区的小文件图，断言 ① 每节点有有限局部坐标 +
// 社区归属；② 每社区有正 bbox + 中心；③ 同输入两次产出逐字节一致（确定性，地图位置稳定
// 根基）。fail-closed：违例即非零退出。
"use strict";

const { execFileSync } = require("child_process");
const path = require("path");

const script = path.join(__dirname, "..", "index.js");

const req = {
  params: { seed: 7, iterations: 300, cardW: 220, cardH: 96, padding: 64, communityGap: 240 },
  nodes: [
    { id: "a/f1.go", community: "c0000" },
    { id: "a/f2.go", community: "c0000" },
    { id: "a/f3.go", community: "c0000" },
    { id: "b/f1.go", community: "c0001" },
    { id: "b/f2.go", community: "c0001" },
  ],
  edges: [
    { source: "a/f1.go", target: "a/f2.go", weight: 3 },
    { source: "a/f2.go", target: "a/f3.go", weight: 2 },
    { source: "b/f1.go", target: "b/f2.go", weight: 4 },
    { source: "a/f1.go", target: "b/f1.go", weight: 1 },
  ],
};

function run() {
  return execFileSync("node", [script], { input: JSON.stringify(req) }).toString();
}

function fail(msg) {
  console.error("smoke FAIL: " + msg);
  process.exit(1);
}

const out1 = run();
const out2 = run();

if (out1 !== out2) fail("非确定性：两次产出不一致");

const res = JSON.parse(out1);
if (!res.nodes || res.nodes.length !== 5) fail("节点数 != 5: " + (res.nodes && res.nodes.length));
if (!res.communities || res.communities.length !== 2) fail("社区数 != 2");

for (const n of res.nodes) {
  if (!isFinite(n.x) || !isFinite(n.y)) fail("节点坐标非有限: " + n.id);
  if (!n.community) fail("节点缺社区: " + n.id);
}
for (const c of res.communities) {
  if (!(c.w > 0) || !(c.h > 0)) fail("社区 bbox 非正: " + c.id);
  if (!isFinite(c.cx) || !isFinite(c.cy)) fail("社区中心非有限: " + c.id);
}

console.log("smoke OK: 5 nodes, 2 communities, deterministic");
console.log(JSON.stringify(res.communities));
