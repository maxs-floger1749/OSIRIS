# OSIRIS Forge — native code collaboration platform

## Product direction
OSIRIS Forge is a first-party development and collaboration platform inspired by GitHub, GitLab and modern DevOps systems. It is not a GitHub API wrapper and is designed for provider-neutral backends and self-hosted deployments.

## Capability map
- Git hosting: create, clone, mirror, import/export, branches, tags, commits, diffs, blame and protected refs.
- Collaboration: issues, labels, milestones, discussions, pull/merge requests, reviews, code owners and merge queues.
- Delivery: CI/CD pipelines, hosted and self-hosted runners, artifacts, release automation and deployment environments.
- Packages: container images, npm, Python and generic artifacts, SBOMs and signed releases.
- Project management: boards, roadmaps, iterations, dependencies, wiki, documentation and snippets.
- Security: secret scanning, dependency and license review, SBOM, code scanning, signed commits, provenance, audit log and vulnerability disclosure.
- Administration: organizations, teams, SSO/OIDC, MFA, RBAC, repository policies, quotas, backups and data residency.
- Developer experience: web editor, terminal-backed workspaces, dev containers, mobile interface, API, CLI, webhooks and integrations.
- AI features: code explanation, test generation, review suggestions, issue triage and release notes. AI suggestions are advisory; they never merge, deploy or publish by themselves.

## Architecture
1. Forge API — versioned REST/GraphQL-compatible API, webhooks, idempotency keys and rate limits.
2. Identity & policy — organizations, teams, RBAC, short-lived sessions, MFA/OIDC and protected operations.
3. Git service — Git smart HTTP/SSH protocol, repository storage, refs, object validation and mirrors.
4. Collaboration service — issues, reviews, discussions, boards and project metadata.
5. Pipeline orchestrator — declarative workflow graph, queue, runner leases, cancellation, timeouts and artifact manifests.
6. Isolated runners — ephemeral containers/VMs, no privileged Docker socket by default, network egress policy, resource limits and secret masking.
7. Artifact/package service — content-addressed storage, checksums, retention and signed provenance.
8. Search/index service — code, issues, docs, symbols and semantic retrieval with access-control filtering.
9. Observability & audit — immutable event trail, metrics, tracing, backup verification and incident response.

## Security invariants
- Private repositories are private by default; authorization is enforced server-side on every object and search result.
- Never put credentials, private source, user data or health data into public artifacts, telemetry, prompts or logs.
- Secrets are injected only into approved jobs, masked in logs and unavailable to untrusted pull-request code.
- Third-party actions must be pinned to immutable commit digests and reviewed.
- Untrusted code runs with read-only repository permissions in ephemeral isolated runners.
- Protected branch merges require passing checks and independent approvals.
- Releases require provenance, checksums and optional signing; publishing is an explicit permission.
- Administrative, permission, secret, merge and deployment operations are audited.
- Arbitrary repository code must never execute on the application server.

## Delivery roadmap
1. Foundation (this PR): provider-neutral contracts, role permissions, branch/repository name validation, merge gate policy, workflow safety policy and unit tests.
2. Persistence: PostgreSQL schema and repositories for organizations, projects, repositories, issues, reviews, checks and audit events. Protected private data paths remain excluded.
3. Git service: Git object storage and smart HTTP transport, import/export, branch/tag operations and diff browser.
4. Collaboration UI: pull requests, code review, issues, discussions, project boards, search and notifications.
5. CI/CD: isolated runners, workflow engine, artifacts, package registry and signed releases.
6. Production: self-hosting, federation/mirroring, backup/restore drills, load tests, threat modelling and independent security review.

## Current implementation boundary
This change supplies contracts, deterministic policies, tests and documentation only. It does not yet host Git repositories, execute workflows, provide a web IDE, store packages or replace GitHub. Those require backend services, storage, runner isolation, migrations, UI and deployment.