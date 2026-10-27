# Generated backend contract

`generated/` comes from the committed [`api/openapi.json`](../../../api/openapi.json) snapshot. Run `npm run api:types` after updating the snapshot, then `npm run api:check` to verify the generated files. The sibling backend source revision and update procedure are recorded in [`api/README.md`](../../../api/README.md). The generator is development-only; runtime requests use the small credentialed fetch wrapper in `client.ts`.
