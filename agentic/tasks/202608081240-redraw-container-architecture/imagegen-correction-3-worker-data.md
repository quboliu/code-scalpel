# Image Gen 定向纠错 3｜只修 Worker—Data 连线

Use case: precise-object-edit

Edit target: the supplied Code Scalpel architecture infographic whose observability paths are already correct.

Change only the violet connections between the two worker cards and the four data-store cards. Preserve all nodes, node positions, text, icons, title, panels, blue access/API paths, orange auxiliary paths, teal observability paths, legend and visual style exactly.

Delete every existing violet connection below "Analysis Workers" and "Generation Worker".

Rebuild exactly these six violet connections:

1. PostgreSQL ↔ Analysis Workers — one clean double-ended arrow labeled "claim jobs / status".
2. MinIO / S3 ↔ Analysis Workers — one clean double-ended arrow labeled "source / artifacts".
3. Analysis Workers → Neo4j — one clean one-way arrow labeled "graph writes".
4. PostgreSQL ↔ Generation Worker — one clean double-ended arrow labeled "claim runs / artifacts".
5. Neo4j → Generation Worker — one clean one-way arrow labeled "graph context".
6. MinIO / S3 ↔ Generation Worker — one clean double-ended arrow labeled "evidence / artifacts".

Hard invariants:

- No violet line may connect Redis to either worker.
- No violet line may connect Analysis Workers to Generation Worker.
- No violet line may connect workers to Renderers or Decompiler.
- No dangling or free-floating violet line.
- Every violet line must visibly touch the boundary of both named cards.
- Route lines in separate orthogonal lanes behind cards; labels must sit beside their own line.
- Do not alter the blue Gin API data-access bus or its four downward branches.
- Do not move, add, duplicate, rename or delete any node.
- Do not change any teal dotted metrics connection.
- Do not add any text or claim.
