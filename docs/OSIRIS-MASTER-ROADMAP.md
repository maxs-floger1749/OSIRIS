# OSIRIS — master roadmap and readiness

Snapshot date: 2026-12-19

## Honest overall estimate

**Estimated completion toward the full stated OSIRIS vision: 15%.**

This is a planning estimate, not a measured engineering KPI, certification, or claim that the system is production-ready. It is intentionally conservative: repository code and passing CI count as software progress; documentation and interfaces count as foundation work only; hardware operation, real-world validation, deployment, and independent certification count as incomplete until demonstrated.

### Workstream estimates

| Workstream | Estimated completion | Evidence / remaining work |
|---|---:|---|
| Core platform, JARVIS and task orchestration | 45% | Local-first routing, task planning, durable task state and API token guard exist; production identity/session, broad tool integration, observability and deployment hardening remain. |
| Learning and model improvement | 15% | Candidate collection and gated CPU LoRA workflow exist; no approved dataset or completed training/evaluation/release pipeline is demonstrated. |
| Device Lab and wearables | 20% | Device contracts and registry foundation merged; wearable/EVA/Vision foundation still needs merge, real adapters, pairing and device testing. |
| Robotics and industrial automation | 15% | Robot and industrial safety contracts/policies merged; adapters, simulation, digital twins, hardware and field validation remain. |
| Elements and energy research | 10% | Research and feasibility contracts/policies merged; scientific data integrations, validated modelling and expert-reviewed engineering projects remain. |
| Defence, cryptography and cybersecurity | 15% | Protective security and crypto/cyber foundations merged; actual defensive tools, key management, lab integration and independent validation remain. |
| Cross-system integration, deployment and real-world verification | 5% | Some shared policy and runtime foundations exist; unified UX, end-to-end testing, secure deployment, Android/Termux verification and hardware acceptance remain. |

These estimates are approximate and not additive. The overall 15% reflects that most new specialist domains are currently foundations, not functioning end-to-end capabilities.

## Delivery phases

1. **Foundation and safety contracts** — typed interfaces, permission scopes, deterministic policy gates, tests and architecture.
2. **Core integrations** — connect modules through the shared OSIRIS runtime, event model, audit trail and approval service.
3. **Simulation and test environments** — synthetic data, digital twins, isolated security lab, energy models and robot simulators.
4. **Real adapters** — add vendor-specific device, wearable, sensor, communications and industrial adapters behind scoped permissions.
5. **Controlled pilots** — supervised, reversible tests with documented acceptance criteria and emergency stop/manual override.
6. **Production hardening** — authentication/session security, backups, monitoring, recovery, privacy reviews, dependency governance and reproducible builds.
7. **Independent validation** — domain experts, safety reviews, legal permits and documented evidence before any regulated or physical deployment.

## Cross-cutting engineering requirements

- One shared core with explicit module boundaries; JARVIS is the main assistant, EVA is the companion persona, ARES is situational awareness and rescue support.
- Local-first inference; remote services only when configured and consented to.
- Least privilege, explicit ownership, fresh approval for sensitive actions, audit trails and revocable permissions.
- Deterministic safety supervisors for physical systems; language models do not directly issue raw motor, hydraulic, electrical or other hazardous control commands.
- No autonomous use of force, weapon targeting, unauthorized access, covert surveillance or safety-interlock bypass.
- Data minimization and strict separation of private user data from public CI and training artifacts.

## Current blockers and truthfulness

- No physical Android/Termux device is connected to this development session; Android compatibility is not yet demonstrated on the user's device.
- No robot, laboratory, generator, wearable or industrial hardware is connected or tested.
- No actual new element has been synthesized or experimentally discovered.
- No energy generator has been built or commissioned.
- No approved training dataset or completed LoRA training run is demonstrated.
- PRs must pass CI and be reviewed before merge. A green CI validates the tested repository checks only, not hardware safety or production readiness.
- Database migrations requiring the user's deployment database remain unapplied until the owner runs them.
- `.osiris_data/` is protected user data: do not read, modify, stage, commit, delete, clean, reset, or upload it without separate explicit authorization.

## Definition of done

OSIRIS is not complete when the repository contains module names or interfaces. A workstream is complete only when it has:
- implemented functionality and documented configuration;
- automated unit, integration and failure-mode tests;
- security and privacy review appropriate to the domain;
- a reproducible installation and upgrade path;
- observability, recovery and rollback;
- successful end-to-end validation in the intended environment;
- human sign-off for regulated or physical operations.
