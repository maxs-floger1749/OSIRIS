# OSIRIS Universal Platform Capabilities

This increment adds reusable foundations rather than claiming finished integrations.

## New subsystems

- Autopilot: bounded dependency-aware plans, capability and scope checks, and explicit approval for external, write, critical or irreversible effects.
- Knowledge Graph: source-attributed nodes and relationships, confidence metadata, search and traversal. The current implementation is in-memory, not persistent.
- Guardian Diagnostics: evidence-backed findings and remediation proposals. State-changing remediation requires owner approval and a rollback plan.
- Business Operations: business-stage tracking, cost/revenue metrics, break-even and evidence coverage. Metrics are estimates, not income promises.
- Digital Twin: isolated what-if scenarios for buildings, robots, factories, vehicles and energy systems. Results are simulated only and never issue hardware commands.
- Capability Registry: provider-neutral integration catalogue with transport, scopes, local-first preference, consent and health status.

## Additional capability roadmap

These foundations are designed to support later modules for CRM, project management, calendar, documents, communication, logistics, procurement, inventory, education, environmental monitoring, home automation, software delivery, observability, backups, accessibility, translation, media workflows and research operations.

## System-wide rules

1. Least privilege: a capability receives only the scopes needed for its task.
2. Consent: remote data paths and sensitive sensors require explicit, revocable consent.
3. Human approval: external, financial, destructive, physical and irreversible actions are held for fresh approval.
4. Evidence: observations retain source, timestamp, confidence and uncertainty.
5. Safety: language models may propose plans but cannot directly issue raw motor, hydraulic, electrical or other hazardous control commands.
6. Recovery: every state-changing remediation or deployment needs a rollback or recovery path.
7. Privacy: no silent recording, covert collection, or automatic export of personal data.
8. Data boundary: protected training and personal data paths are excluded from this change and must not be read, staged, changed, reset, cleaned or uploaded.

## Current limitations

No external provider is connected by these contracts. No real device, robot, home, industrial system, broker, payment provider or cloud account is controlled. No persistent knowledge graph, production diagnostics scheduler, digital-twin physics engine, CRM UI or revenue workflow is delivered here. Integrations require separate adapters, credentials stored outside the repository, tests and explicit owner approval.
