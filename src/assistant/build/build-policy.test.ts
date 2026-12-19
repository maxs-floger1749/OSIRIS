import { describe, expect, it } from 'vitest';
import { evaluateBuildExecution, requiredApprovalsForTask, validateBuildProject } from './build-policy';
import type { BuildProject } from './build-types';
const project: BuildProject = {
 id:'p1', ownerId:'owner1', title:'Low voltage sensor board', domain:'electronics', objective:'Build and test a sensor board',
 requirements:[{id:'r1',description:'Read sensor',measurableAcceptance:'Returns valid readings'}],
 materials:[{id:'m1',name:'PCB',quantity:1,unit:'piece',specification:'Approved PCB',approvedAlternatives:[],hazard:'low_voltage_electronics'}],
 tasks:[{id:'t1',title:'Design',stage:'design',status:'completed',dependsOn:[],requiredApprovals:[]},{id:'t2',title:'Solder board',stage:'soldering',status:'ready',dependsOn:['t1'],requiredApprovals:[]}],
 designRevision:'A',riskAssessmentComplete:true,permits:[],createdAt:'2026-12-19T00:00:00Z'
};
const environment={simulationPassed:true,emergencyStopAvailable:true,manualOverrideAvailable:true,trainedOperatorPresent:true,workAreaControlled:true,protectiveEquipmentChecked:true};
describe('OSIRIS end-to-end build policy',()=>{
 it('validates measurable project plans and dependencies',()=>{expect(validateBuildProject(project).valid).toBe(true);expect(validateBuildProject({...project,tasks:[{...project.tasks[0],dependsOn:['missing']}]}).valid).toBe(false);});
 it('rejects dependency cycles and duplicate material IDs',()=>{const cyclic={...project,tasks:[{...project.tasks[0],dependsOn:['t2']},project.tasks[1]]};expect(validateBuildProject(cyclic).reasons).toContain('Task dependency graph must be acyclic.');expect(validateBuildProject({...project,materials:[...project.materials,{...project.materials[0],name:'Second PCB'}]}).reasons).toContain('Material IDs must be unique.');});
 it('requires operator and owner approval for soldering',()=>{expect(requiredApprovalsForTask(project,'soldering')).toEqual(expect.arrayContaining(['owner','qualified_operator']));});
 it('blocks soldering until fresh task-scoped approvals exist',()=>{const result=evaluateBuildExecution({project,task:project.tasks[1],approvals:[],environment,now:'2026-12-19T12:00:00Z'});expect(result.allowed).toBe(false);expect(result.reasons.some(x=>x.includes('Fresh task-scoped approval'))).toBe(true);});
 it('blocks a task that is not registered or not ready',()=>{const missing=evaluateBuildExecution({project,task:{...project.tasks[1],id:'unknown'},approvals:[],environment,now:'2026-12-19T12:00:00Z'});expect(missing.reasons).toContain('Task is not part of this project.');const complete=evaluateBuildExecution({project,task:{...project.tasks[1],status:'completed'},approvals:[],environment,now:'2026-12-19T12:00:00Z'});expect(complete.reasons).toContain('Only a ready task may enter execution; duplicate or resumed execution is blocked.');});
 it('blocks physical work when emergency stop or operator is absent',()=>{const result=evaluateBuildExecution({project,task:project.tasks[1],approvals:[],environment:{...environment,emergencyStopAvailable:false},now:'2026-12-19T12:00:00Z'});expect(result.reasons).toContain('Emergency stop is unavailable.');});
 it('requires licensed engineering, safety and authority approvals for buildings',()=>{const building={...project,domain:'building' as const};expect(requiredApprovalsForTask(building,'commissioning')).toEqual(expect.arrayContaining(['owner','licensed_engineer','safety_officer','authority']));});
 it('requires simulation before physical build stage',()=>{const result=evaluateBuildExecution({project,task:{...project.tasks[1],stage:'simulation',dependsOn:[]},approvals:[],environment:{...environment,simulationPassed:false},now:'2026-12-19T12:00:00Z'});expect(result.reasons).toContain('Required simulation has not passed.');});
});
