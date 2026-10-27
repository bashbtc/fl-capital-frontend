# Backend API contract snapshot

`openapi.json` is a copy of `../backend/openapi.json` at backend commit `ff6c3767799c8538f1e8b070da4c285dfefc874e`. The sibling backend is the source of truth, but a frontend checkout needs only this committed snapshot to regenerate types and pass CI.

When the backend contract changes, copy its `openapi.json` here, record the new backend commit in this file, run `npm run api:types`, and review and commit the snapshot and generated types together. `npm run api:check` regenerates into a temporary directory and fails if the committed types differ, without changing them. It checks consistency with this snapshot; it does not detect newer backend revisions automatically.
