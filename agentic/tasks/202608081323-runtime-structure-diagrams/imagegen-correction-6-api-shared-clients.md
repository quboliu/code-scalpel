# Correction 6：API request 与 background 关系

```text
Use case: precise-object-edit
Input images: Image 1 is the edit target, the corrected Gin API request and goroutine model.
Primary request: change only the two blue dotted vertical connectors below "handler → service".
Required edit:
- Delete both blue dotted connectors from handler/service to the background goroutines box.
- Add one blue dotted arrow from the bottom of "handler → service" directly to the top edge of "shared clients / pools".
- Route this arrow beside the background goroutines box without touching or terminating on that box.
Constraints: preserve all nodes, text, request flow, main/background goroutine arrows, shared-client contents, Go runtime panel, Compose note, legend and canvas exactly; the handler must not point to background goroutines; no watermark.
```
