# OSIRIS Device Lab — universal architecture

## Goal
One capability-based device automation layer for microcontrollers, Android,
computers, routers and IoT equipment over BLE, Wi-Fi/IP, USB, serial, SSH, HTTP and
MQTT. Device support is adapter-driven: OSIRIS must never assume every device can
be remotely configured or reflashed.

## Architecture layers
1. Intent and planning: JARVIS creates a typed, bounded plan and selects the target.
2. Discovery: adapters enumerate devices visible through granted host permissions.
3. Identity and compatibility: inspect model, hardware revision, bootloader, firmware.
4. Build pipeline: compile in an isolated workspace and produce a hashed artifact.
5. Validation: verify hash, target compatibility, signature where supported, size,
   power/connection prerequisites and recovery path.
6. Approval and execution: read operations are separately scoped; writes, reboot and
   firmware flashing require fresh approval for the exact target and operation.
7. Post-flight: verify health/version, record audit events and report recovery steps.

## Adapter contract
The first implementation introduces typed DeviceAdapter, DeviceDescriptor,
DeviceFirmwareArtifact, operation scopes and a DeviceRegistry. Concrete adapters
must be independently tested and declare supported transports and capabilities.
A transport being available does not imply the device supports flashing over it.

## Planned adapter families
- BLE GATT: discovery, service/characteristic inspection and documented writes.
- Wi-Fi/IP: local HTTP APIs, MQTT, SSH and vendor-supported OTA endpoints.
- USB/serial: bootloader discovery and supported flash tools.
- Microcontrollers: ESP32/ESP8266, Arduino-compatible boards and STM32.
- Android: ADB/fastboot only where enabled and authorized; locked devices cannot be
  silently reflashed by an ordinary app.
- Computers and routers: authenticated management APIs and vendor update methods.

## Safety and security invariants
- No arbitrary network scanning; discovery is bounded to explicit interfaces, user
  selected ranges or known devices.
- No credential guessing, lock bypass, exploit-based flashing or hidden persistence.
- Never flash unknown hardware, mismatched images or unverified artifacts.
- Keep backups where technically supported; preserve recovery/bootloader access.
- Writes, flashing and reboot need fresh, target-specific approval.
- Credentials remain in a local secret store and never enter prompts, logs or Git.
- Failed/interrupted flashing is reported as requiring recovery; it is not replayed.
- All actions are auditable and cancellable where the transport supports it.

## Delivery sequence
1. Core contracts, registry and policy tests (this foundation).
2. Secure authenticated device API and audit/event store.
3. Mock adapter and deterministic simulator tests.
4. BLE and Wi-Fi read-only discovery/inspection adapters.
5. ESP32/ESP8266 and Arduino build adapters.
6. Explicitly approved firmware upload and post-flash verification.
7. STM32, Android, router, desktop and vendor-specific adapters.

## Current limitations
This foundation does not yet discover or program physical devices. No hardware adapter
is registered, no firmware is built or flashed, and no Android/Termux hardware test
has been performed. Hardware support will be delivered per family after protocol and
recovery testing.
