# OSIRIS Build Orchestrator

## Purpose
Turn an owner-approved goal into a traceable end-to-end project: requirements, research, CAD/design, simulation, bill of materials, supplier comparison, procurement approval, fabrication, soldering, assembly, inspection, testing, certification, commissioning and maintenance.

## Domains
- Electronics: PCB design, component selection, soldering plans, wiring diagrams, enclosure fabrication, continuity/functional test plans and repair records.
- UAV/UGV/robotics: requirements, airframe/chassis and payload-free mission design, CAD, simulation, BOM, assembly, bench tests and licensed/operator flight readiness checks.
- Manufacturing: process planning, work instructions, tooling, quality inspection, traceability and maintenance.
- Buildings/infrastructure: site survey, architectural and structural design coordination, geotechnical/utility studies, materials takeoff, permit register, construction sequence, inspections and handover.

## Autonomous planning loop
1. Clarify goal, constraints, environment, budget, deadline and acceptance tests.
2. Decompose the goal into tasks with dependencies and measurable outputs.
3. Research standards, designs, suppliers and alternatives with source/date/evidence.
4. Generate CAD/diagrams/simulations and review design risks.
5. Produce a bill of materials, compare suppliers and estimate landed cost; never purchase without explicit owner approval.
6. Prepare work instructions, tool lists, operator competencies and safety checklists.
7. Execute only approved stages through registered tools/adapters and supervised workcells.
8. Capture measurements, photos where consented, test reports, serials and material traceability.
9. Stop on failed checks, unexpected conditions, lost communications or safety interlock faults.
10. Produce as-built documentation, maintenance plan and final acceptance report.

## Soldering and electronics
Support PCB design review, component/BOM selection, assembly order, solder-joint inspection checklists, continuity tests, low-voltage bench test procedures, rework tracking, ESD controls, fume extraction and temperature-controlled station status. Physical soldering is performed by a trained person or a qualified, guarded machine cell; the AI may prepare and supervise the checklist but cannot bypass guards or safety interlocks.

## Drones and robots
Support benign civilian research, CAD, digital twins, simulation, component sourcing, assembly planning, bench validation and maintenance. Flight or mobile operation requires legal/operator checks, geofencing, manual override, emergency stop/return procedures, safe test area and fresh approval. No weaponization, targeting, harmful payloads or autonomous attack functions.

## Buildings and construction
Support conceptual design, BIM/CAD coordination, quantity takeoffs, procurement planning, scheduling, quality checklists and inspection records. Site-specific structural, electrical, fire, geotechnical and utility decisions require qualified licensed professionals and applicable permits. Excavation, lifting, hot work, confined spaces and structural alterations require site controls and human supervision. OSIRIS must never independently start construction or certify structural safety.

## Execution and safety gates
Physical tasks require an accountable operator, controlled work area, protective equipment, emergency stop, manual override, task-specific fresh approval from a named approver, exact stage-scoped approval and verified prerequisites. Project validation rejects cyclic task dependencies, duplicate requirement/material IDs and malformed timestamps. Execution accepts only registered tasks in the ready state; completed, in-progress or replayed tasks are blocked. Buildings require licensed engineer, safety officer and authority/permit hold points. Procurement, financial transactions, irreversible changes and commissioning require explicit owner approval. Approval is scoped to one task and expires.

## Current implementation
This initial change provides domain contracts, deterministic project validation, approval requirements, physical execution gates and unit tests. It does not yet control soldering stations, robots, drones, CNC machines, construction machinery, suppliers or payment systems. Real adapters, simulation integrations, field tests and legal certification are future stages.