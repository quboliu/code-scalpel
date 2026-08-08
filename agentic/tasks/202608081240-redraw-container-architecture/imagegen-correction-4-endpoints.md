# Image Gen 定向纠错 4｜只移动三个错误端点

Use case: precise-object-edit

Edit target: the supplied Code Scalpel architecture infographic.

Preserve the entire image exactly except for the bottom endpoint routing of three named violet connections. Do not redraw, move or restyle any node, title, panel, text, blue line, orange line, teal line, already-correct violet line or legend.

Move only these three wrong bottom endpoints:

1. The violet line labeled "source / artifacts" currently ends at PostgreSQL. Keep its top endpoint at Analysis Workers, but move its bottom endpoint so that it visibly touches the top center of "MinIO / S3". It must become Analysis Workers ↔ MinIO / S3.
2. The violet line labeled "claim runs / artifacts" currently ends at Redis. Keep its top endpoint at Generation Worker, but move its bottom endpoint so that it visibly touches the top center of "PostgreSQL". It must become PostgreSQL ↔ Generation Worker.
3. The violet line labeled "graph context" currently ends near MinIO / S3. Keep its top endpoint at Generation Worker, but move its bottom endpoint so that it visibly touches the top center of "Neo4j". The arrow direction must be Neo4j → Generation Worker.

Preserve these three already-correct violet connections without any change:

- PostgreSQL ↔ Analysis Workers, "claim jobs / status".
- Analysis Workers → Neo4j, "graph writes".
- MinIO / S3 ↔ Generation Worker, "evidence / artifacts".

Routing constraints:

- Use orthogonal violet lanes behind cards.
- It is acceptable for the three corrected lines to travel horizontally, but they must never cross through a card or label.
- No violet line may touch Redis.
- No dangling endpoints.
- Exactly six violet worker-data connections after editing.
- Do not add, delete, duplicate or rename text or nodes.
