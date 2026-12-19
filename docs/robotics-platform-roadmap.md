# OSIRIS Robotics Platform — roadmap

This document extends Device Lab to mobile robots, aerial systems and physical
manipulation. It is a design roadmap, not a claim that hardware control is already
implemented.

## Platform families
- **UAV / drones:** civilian inspection, mapping, education and research platforms.
  Flight stack adapters must use documented vendor/autopilot interfaces and respect
  geofencing, local aviation rules, remote identification where applicable, weather,
  battery reserve and visual-line-of-sight requirements.
- **UGV / unmanned ground vehicles:** wheeled/tracked research rovers, indoor
  logistics and inspection platforms. Enforce low-speed limits, obstacle detection,
  safe stopping distance, pedestrian-aware operation and a physical emergency stop.
- **Manipulator arms and grippers:** modular joints, end effectors, force/torque
  sensing, collision limits, workspace boundaries and a safe release state.
- **Robot body / humanoid or modular chassis:** power distribution, compute,
  communications, sensor bus, joint controllers, thermal monitoring and a replaceable
  module interface. Start with a stationary bench rig before mobile prototypes.
- **Fabrication and iteration:** CAD, simulation, bill of materials, manufacturability
  checks, controlled build instructions and versioned hardware/software manifests.
  OSIRIS may help design and document parts; fabrication and assembly remain
  supervised physical processes.

## Shared software architecture
1. **Platform profile:** geometry, capabilities, sensors, actuators, power and limits.
2. **Digital twin:** simulation model and hardware/software revision identity.
3. **Mission planner:** typed objective, route/workspace, constraints and abort rules.
4. **Safety supervisor:** independent limits, geofence/workspace boundary, collision
   checks, battery reserve, communication-loss behavior and emergency stop.
5. **Adapter layer:** vendor/autopilot/ROS 2 interfaces; no direct arbitrary actuator
   commands from the language model.
6. **Operator approval:** explicit approval of the exact mission, target and safety
   envelope before any physical movement.
7. **Telemetry and audit:** record state transitions, faults, operator decisions and
   post-mission checks.

## Hardware/software stack candidates
- ROS 2 for robot middleware and simulation integration.
- PX4 or ArduPilot for compatible civilian UAV autopilots.
- MAVLink only through constrained, authenticated adapters and approved command sets.
- micro-ROS / CAN / serial adapters for embedded controllers.
- Gazebo or another simulator for virtual integration and regression tests.
- CAD and parametric part workflows for arms, grippers, chassis and enclosures.

Specific components and stacks are selected per target after compatibility and safety
review; this list is not a blanket authorization to control arbitrary devices.

## Mandatory safety properties
- No autonomous takeoff, flight, driving, arm movement or fabrication-machine start
  without fresh operator approval.
- A language model proposes missions; a deterministic safety supervisor validates
  them. The model never bypasses limits or directly drives motors.
- UAV missions require configured geofence, return/land behavior, battery reserve,
  link-loss response and human override. No operation near people or restricted airspace
  without legal authorization.
- UGV missions require speed caps, obstacle detection, pedestrian-safe stopping and
  accessible physical emergency stop.
- Manipulators require force/torque and joint limits, workspace boundaries, collision
  detection, guarded teach mode and emergency stop.
- Any safety sensor fault, stale telemetry, unexpected localization loss or comms loss
  transitions to a platform-specific safe state. If safe state cannot be guaranteed,
  motion is inhibited.
- No weapon payloads, targeting, pursuit, harmful interception, or conversion into
  weapon systems. No disabling geofences, safety interlocks or remote identification.
- Design/build assistance is limited to lawful civilian and research purposes; physical
  fabrication and powered actuation require supervision and interlocks.

## Development stages
1. Pure software contracts and simulation tests.
2. Digital-twin profiles and mission validation in simulation only.
3. Stationary gripper/arm test rig with force limits and emergency stop.
4. Low-speed indoor UGV with remote stop and obstacle sensing.
5. Tethered or netted UAV bench/flight testing in an authorized controlled area.
6. Outdoor autonomy only after independent safety review, legal checks and supervised
   flight/drive trials.
7. Modular body integration after each subsystem passes isolated safety tests.

## Current implementation boundary
The current Device Lab PR adds typed platform, mission, telemetry and authorization
contracts plus unit tests. It does not connect to ROS 2, PX4, ArduPilot, MAVLink or
real actuators. No drone, vehicle, arm or robot body has been built or controlled.
