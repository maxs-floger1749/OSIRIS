# EVA — companion, health and wearable architecture

## Purpose

EVA is OSIRIS's personal AI companion. It provides warm conversation, configurable
voice/personality, reminders, personal organization and consent-based health summaries.
EVA is an AI system, not a human partner or a medical professional. It must not claim
human feelings, create emotional dependency, discourage human relationships, or present
uncertain sensor readings as clinical facts.

## Architecture

1. Companion profile: user-selected name, language, voice, warmth, initiative and memory preferences.
2. Conversation gateway: routes text and speech to the local OSIRIS intelligence runtime by default. Cloud processing is off for health data unless separately enabled with explicit consent.
3. Wearable adapters: read supported data through operating-system health APIs (Android Health Connect, Apple HealthKit) or documented vendor APIs.
4. Health timeline: stores normalized observations with source, timestamp, unit and quality/provenance. Device-measured, user-reported and estimated values remain distinguishable.
5. Health summaries: explain trends and data gaps, never diagnose or change medication.
6. Voice I/O: phone/watch microphone or earbud microphone is accessed only through the operating system permission model and an active, visible session.
7. Privacy controls: per-purpose consent, connection status, data export/deletion, retention controls and an immediate microphone mute.

## Wearable connection model

- Android: use Health Connect for supported health records. Watch microphone access generally requires a companion app and explicit Android runtime permissions; actual background behavior depends on OS version, watch vendor and app lifecycle.
- Apple: use HealthKit permissions for supported health data. Watch microphone and audio behavior must use supported watchOS APIs and user-visible app/session states.
- Earbuds: use the phone/watch operating system's selected audio input route. Bluetooth earbuds do not grant an app permission to listen invisibly.
- Vendor APIs: optional adapters must document scopes, rate limits, data provenance, revocation and whether data leaves the device.
- No assumption is made that every smartwatch exposes ECG, blood pressure, glucose, oxygen or continuous microphone data. Only report capabilities actually provided.

## Audio modes

- push_to_talk: user explicitly presses a control.
- wake_word_local: optional local wake-word detection, if supported by the device and OS. It must not upload ambient audio; the user can disable it.
- active_session: time-bounded conversation with visible recording indicator.
- Raw audio persistence is disabled by default. Transcripts, if enabled, require separate consent and retention settings.

## Consent and data minimization

Consent is purpose-specific: health reading, health reminders, microphone sessions, notifications, companion personalization, emergency contacts and cloud processing are separate grants. Revocation must stop future access. Health data and transcripts must never be written to Git, public artifacts, application logs, analytics or the protected private data directory. Use encrypted local storage and narrowly scoped access tokens in the eventual runtime. Do not place health values, audio, personal identifiers or secrets in source fixtures.

## Safety and medical boundaries

- Preserve source, timestamp, unit and measurement quality; show missing/stale data.
- Never infer a diagnosis from a single wearable reading.
- Do not recommend medication changes or claim that a wearable can rule out an emergency.
- Emergency escalation must be opt-in and separately configured; do not silently contact third parties. For a suspected immediate emergency, advise contacting local emergency services.
- Health summaries are informational and should be reviewed by qualified clinicians when medical decisions are involved.

## Delivery sequence

1. Typed contracts, consent checks and unit tests (this foundation).
2. Local encrypted health timeline and user-facing privacy controls.
3. Read-only Android Health Connect adapter and simulated wearable fixtures.
4. iOS HealthKit adapter, if/when a supported iOS client exists.
5. Voice session controls and Bluetooth audio routing in a native companion app.
6. Notifications, reminders and opt-in emergency contact workflow.
7. Device-specific integrations after permission, lifecycle, security and data-quality testing.

## Current implementation boundary

This foundation adds contracts, deterministic consent helpers and documentation only.
It does not connect to a real watch, phone health store, earbuds or microphone. No
personal health data has been collected. No diagnosis or emergency monitoring service
is implemented. The protected private data directory is not accessed or changed.
