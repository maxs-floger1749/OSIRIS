# OSIRIS Wear, E.V.A., Health and Vision

## Product direction

The user selected:
- Watch: device-agnostic ("other"), so the architecture must not assume Apple Watch or Wear OS.
- Connectivity: hybrid, preferring a local phone/home/edge bridge and using remote connectivity only with explicit consent.
- Glasses: both a lightweight camera/audio assistant and full AR display glasses.

## Architecture

- `wearables/`: vendor-neutral descriptors, transport and adapter contracts, permissions, local-first hybrid route selection.
- `health/` (next integration stage): normalized observations, freshness and plausibility validation, trend summaries and user-controlled data retention.
- `eva/`: warm companion persona policy, language/tone preferences, consent-based proactive check-ins, quiet hours.
- `vision/`: display cards and camera privacy gate.
- JARVIS remains the shared orchestration and identity layer. EVA is a persona/service, not a second owner of credentials or device permissions.

## Hybrid connectivity

1. Prefer local Bluetooth/Wi-Fi bridge when available.
2. Use remote/LTE path only when explicitly enabled for the device and data category.
3. If both paths are unavailable, queue only non-sensitive notifications locally where supported; do not silently upload health or microphone data.
4. Device adapters must declare actual capabilities. Do not assume a generic watch supports LTE, microphone access, continuous sensors, or arbitrary background execution.

## Health data safeguards

- Collect only metrics the paired device exposes and the user enables.
- Preserve source device, unit, observation time, and optional confidence.
- Reject implausible, malformed, future-dated, or stale samples before summarizing.
- Explain uncertainty and distinguish device estimates from clinical measurements.
- Recommendations are wellness information, not diagnosis, treatment, or emergency monitoring.
- Do not infer mental state or medical conditions from HRV, sleep, voice, or other proxies.
- Provide deletion/export controls and clear retention settings in a later storage implementation.

## Voice and audio

- Microphone activation must be explicit, visible/audible where the platform supports it, and revocable.
- Prefer on-device wake-word and speech processing where available.
- Do not continuously record or upload ambient conversations by default.
- Respect OS background-execution and headset permissions.

## Vision glasses

- Support a minimal notification/audio-first profile and a full AR profile.
- Camera use requires permission, a visible capture indicator, and a user-initiated capture request.
- Do not perform covert recording or continuous identification of bystanders.
- HUD cards should be short-lived, readable, and dismissible; avoid obstructing normal vision.

## EVA persona

EVA may be warm, attentive, supportive, and personalized by explicit preferences. She must be transparent that she is AI, avoid emotional manipulation or dependency, encourage human support when appropriate, and never present herself as a medical professional.

## Current implementation boundary

This change adds platform-neutral contracts and policy helpers only. It does not pair with real watches, access health sensors, record audio, render to AR glasses, or provide medical monitoring. Hardware-specific adapters and integration tests remain future work.
