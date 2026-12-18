import type { ApprovalRequest, AssistantTask, ClientPlatform } from '../core/task-types';
import type { MemoryType } from '../memory/memory-contract';

export interface DeviceRegistration {
  deviceId: string;
  userId: string;
  platform: ClientPlatform;
  displayName: string;
  pushToken?: string;
  capabilities: {
    voiceInput: boolean;
    voiceOutput: boolean;
    localFsAgent: boolean;
  };
  lastSeenAt: string;
}

export type SyncEvent =
  | { eventSeq: number; type: 'task.updated'; task: AssistantTask }
  | { eventSeq: number; type: 'task.delta'; taskId: string; chunk: string }
  | { eventSeq: number; type: 'approval.required'; approval: ApprovalRequest }
  | { eventSeq: number; type: 'approval.resolved'; approvalId: string; status: ApprovalRequest['status'] }
  | { eventSeq: number; type: 'memory.updated'; memoryId: string; memoryType: MemoryType };

type DistributiveOmit<T, K extends PropertyKey> =
  T extends unknown ? Omit<T, K> : never;

export type SyncEventInput = DistributiveOmit<SyncEvent, 'eventSeq'>;
