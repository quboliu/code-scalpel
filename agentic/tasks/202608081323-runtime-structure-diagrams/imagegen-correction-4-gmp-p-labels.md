# Correction 4：GMP 的 P 数量表达

```text
Use case: precise-object-edit
Input images: Image 1 is the edit target, the Go G-P-M scheduling diagram.
Primary request: change only the three P cards and their immediate caption area.
Required edit:
- Each purple card must contain only the exact text "P · execution context".
- Remove "count = GOMAXPROCS" from every individual P card.
- Add one shared caption centered above the row of P cards: "number of P = GOMAXPROCS".
Constraints: change only P-card text and the single shared caption; preserve all G cards, run queues, work stealing, netpoll, M, CPU, syscall, GC, arrows, style and canvas exactly; no watermark.
```
