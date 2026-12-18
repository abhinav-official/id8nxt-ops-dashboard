# ID8NXT core build

Implemented the Fastify API, TypeScript decision metrics, React dashboard and responsive layouts. Added project guidance, design notes and run instructions.

## Verification

Node v20.20.2 passed typecheck, all 18 Vitest tests and the production build. Local HTTP checks returned 200 for health, summary, services, usage and the SPA fallback. An unknown API route returned 404. Local browser inspection at 390 × 844 confirmed the narrow layout, keyboard service selection and expandable row details.

The API retains the trial reason strings. Display copy adds spaces in recent 3, prior 7 and last 3. Raw data is ignored by Git. The derived snapshot and quality attribution are ready for version control. No repository was created, and no deployment or submission was performed.

```json
{
  "files": [
    "package.json",
    "package-lock.json",
    ".gitignore",
    "tsconfig.json",
    "tsconfig.client.json",
    "vite.config.ts",
    "index.html",
    "src/server.ts",
    "src/server/app.ts",
    "src/server/data.ts",
    "src/server/metrics.ts",
    "src/server/normalize.ts",
    "src/shared/types.ts",
    "src/client/main.tsx",
    "src/client/style.css",
    "tests/core.test.ts",
    "data/derived-daily.json",
    "data/quality-events.json",
    "README.md",
    "AGENTS.md",
    "DESIGN.md",
    "proof/pre-submit/test-output.txt",
    "proof/pre-submit/build-output.md"
  ],
  "tests": { "passed": 18, "failed": 0, "typecheck": "pass", "build": "pass" },
  "pass": true,
  "failReason": null
}
```
