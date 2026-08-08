# Correction 9：layout-forcemap 父进程

```text
Use case: precise-object-edit
Input images: Image 1 is the edit target, the latest complete Code Scalpel process and subprocess map.
Primary request: change only the three layout-forcemap cards and their vertical arrows in the TRANSIENT SUBPROCESSES band.
Required edit:
- Delete all three duplicate "layout-forcemap · Node (optional transient)" cards.
- Delete every vertical arrow from Go analyzer, Java, Joern or TypeScript engine cards to layout-forcemap.
- Add one standalone transient card in the freed lower-left whitespace with exactly two lines: "layout-forcemap · Node" and "optional post-success · parent = worker".
- Do not draw any arrow to this new card. The explicit parent text is the source of truth.
Constraints: change only the layout-forcemap cards/arrows and their freed whitespace; preserve all Analysis Worker→analyze-runner→language alternative topology, Generation Worker, renderers, bottom services, legends, title, colors and positions exactly; no watermark.
```
