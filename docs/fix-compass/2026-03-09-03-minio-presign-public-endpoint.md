# Fix Compass 03

## Identity

- Date: 2026-03-09
- Scope: Upload URL generation via MinIO
- Symptom: `projects upload` failed with `api error (500): Failed to generate upload URL`
- Severity: Critical
- Status: Fixed

## Field Signal

- Server logs showed:
  - `failed to generate presigned upload URL`
  - `Get "http://localhost:9000/codescalpel/?location=": dial tcp [::1]:9000: connect: connection refused`
- The failure happened before any bytes of the ZIP were uploaded.

## Root Cause

- The server constructed a second MinIO client from `MINIO_PUBLIC_ENDPOINT=http://localhost:9000` for presigning.
- Inside the server container, `localhost:9000` points back to the server container, not the MinIO container.
- MinIO's presign path still needs to talk to the object store, so using the public endpoint for server-side connectivity broke upload URL generation.

## Repair

- Kept a dedicated presign client for the externally reachable endpoint.
- Set the MinIO region default to `us-east-1` so the SDK can presign without probing bucket location through the public endpoint.
- Presigned URLs are now generated directly for the final public host, preserving signature integrity.

## Verification

- The presign path no longer needs to probe `http://localhost:9000/?location=` from inside the server container.
- Generated URLs are signed for the same host that external CLI and browser clients actually call.

## Prevention

- Separate "server connectivity endpoint" from "public upload endpoint", but ensure presigning uses the final externally visible host.
- Provide an explicit region for S3-compatible storage to avoid runtime endpoint discovery against unreachable public addresses.
