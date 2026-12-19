# Assistant API security

The owner-only task and approval endpoints fail closed unless
`OSIRIS_ASSISTANT_API_TOKEN` is configured with at least 32 characters.

Generate a high-entropy token locally (do not commit it):

```bash
openssl rand -hex 32
```

Set the result as the server-side environment variable
`OSIRIS_ASSISTANT_API_TOKEN` in the environment that runs OSIRIS. Keep it
out of Git, browser bundles, screenshots, logs, and chat messages.

Trusted local clients must send:

```http
Authorization: Bearer YOUR_TOKEN
```

The token is compared in constant time after checking equal byte length.
Requests without a valid token receive HTTP 401. The task API no longer trusts
client-supplied user IDs or device IDs, and new tasks receive only
`memory:read`. Do not expose this bearer token to an untrusted browser or
public hosting environment. A dedicated HttpOnly-cookie login/session flow is
still needed before enabling ordinary browser access or remote deployment.

This guard currently protects:
- `GET/POST /api/assistant/tasks`
- `POST /api/assistant/approvals/:approvalId`

It does not claim to authenticate every OSIRIS API route.
