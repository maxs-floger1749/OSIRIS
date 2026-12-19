# OSIRIS Workshop Equipment Layer

## Purpose
Provide a vendor-neutral, safety-gated adapter contract for compatible soldering stations, reflow equipment, 3D printers, CNC machines, laser cutters, test benches, robotic cells and inspection cameras.

## Supported workflow
1. Discover equipment and inspect its identity, firmware, declared capabilities and safety devices.
2. Import an approved project artifact (CAD, Gerber, G-code, test procedure or machine-specific job package).
3. Verify artifact provenance, revision and SHA-256 digest.
4. Prepare a job and confirm machine-specific material/tooling profile.
5. Check interlocks, emergency stop, manual override, operator presence, work-area clearance, inspection status, ventilation and PPE.
6. Obtain a fresh owner approval scoped to this exact job and action.
7. Submit the job to a registered adapter and observe status/telemetry.
8. Stop and raise an incident on unexpected telemetry, lost communications, safety faults or operator intervention.
9. Record inspection, measurements, material batch and completion evidence.

## Equipment families
- Soldering/rework: station discovery, temperature/health telemetry, work instructions and supervised start/stop.
- Reflow: approved thermal profile, ventilation and guarded operation.
- 3D printing: model validation, material profile, enclosure/ventilation checks and supervised job start.
- CNC/laser: toolpath validation, workholding, enclosure/guard checks and trained operator hold points.
- Test bench: instrument configuration, calibration status, bounded test plan and measurement capture.
- Robotic cell: safety-rated cell state, fenced workspace, independent safety controller and manual recovery.

## Non-negotiable controls
- The AI cannot bypass interlocks, defeat emergency stops, raise safety limits or hide faults.
- Emergency stop must remain available locally and must not depend on network or AI availability.
- Physical starts, reset, calibration and hazardous operations require fresh, task-scoped authorization and trained operator presence.
- Machine-specific adapters must be reviewed and validated by the equipment integrator; generic network commands are not accepted as a safety system.
- Never send arbitrary LLM-generated motion, heat or toolpath commands directly to equipment.
- Construction, mains electrical, high-energy batteries, flight, lifting and confined-space work retain their specialist engineering and regulatory approvals.

## Current implementation boundary
This is a set of contracts, policy checks and unit tests only. No real machine protocol, soldering station, printer, CNC, laser or robot is connected or controlled yet.
