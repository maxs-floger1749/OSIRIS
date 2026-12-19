import { describe, expect, it } from 'vitest';
import { evaluateWorkshopCommand, validateEquipment, validateJobArtifact } from './workshop-policy';
import type { WorkshopCommandContext, WorkshopEquipment } from './equipment-types';
const equipment: WorkshopEquipment = { id:'solder-1',kind:'soldering_station',manufacturer:'Example',model:'S1',transports:['usb'],capabilities:['inspect','prepare_job','start_job','stop_job','emergency_stop'],hazards:['heat','fumes','mains_voltage'],safetyInterlocksPresent:true,emergencyStopPresent:true,manualOverridePresent:true };
const context: WorkshopCommandContext = {
 equipment,job:{id:'job-1',equipmentId:'solder-1',artifact:{id:'a1',projectId:'p1',revision:'A',sha256:'a'.repeat(64),verified:true,format:'gerber'},operation:'soldering',estimatedMinutes:20,materialProfile:'lead-free',operatorId:'operator-1',status:'ready'},
 action:'start_job',safety:{interlocksHealthy:true,emergencyStopHealthy:true,manualOverrideHealthy:true,operatorPresent:true,workAreaClear:true,ventilationVerified:true,protectiveEquipmentVerified:true,inspectionCurrent:true},
 approvals:[{id:'approval-1',jobId:'job-1',approverId:'owner-1',scope:'start_job',grantedAt:'2026-12-19T10:00:00Z',expiresAt:'2026-12-19T12:00:00Z'}],now:'2026-12-19T11:00:00Z'
};
describe('OSIRIS workshop equipment safety policy',()=>{
 it('requires declared safety controls for equipment that can start physical jobs',()=>{expect(validateEquipment(equipment).valid).toBe(true);expect(validateEquipment({...equipment,emergencyStopPresent:false}).valid).toBe(false);});
 it('requires verified artifacts with SHA-256 digests',()=>{expect(validateJobArtifact(context.job.artifact).valid).toBe(true);expect(validateJobArtifact({...context.job.artifact,sha256:'bad'}).valid).toBe(false);});
 it('allows a safe approved job start',()=>{expect(evaluateWorkshopCommand(context).allowed).toBe(true);});
 it('blocks start when interlocks fail or operator is absent',()=>{expect(evaluateWorkshopCommand({...context,safety:{...context.safety,interlocksHealthy:false}}).allowed).toBe(false);expect(evaluateWorkshopCommand({...context,safety:{...context.safety,operatorPresent:false}}).allowed).toBe(false);});
 it('requires a fresh approval scoped to this job and action',()=>{expect(evaluateWorkshopCommand({...context,approvals:[]}).allowed).toBe(false);expect(evaluateWorkshopCommand({...context,approvals:[{...context.approvals[0],jobId:'other-job'}]}).allowed).toBe(false);});
 it('keeps emergency stop available without an owner approval',()=>{expect(evaluateWorkshopCommand({...context,action:'emergency_stop',approvals:[]}).allowed).toBe(true);});
});
