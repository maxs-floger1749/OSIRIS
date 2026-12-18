export type MemoryType = 'working' | 'episodic' | 'semantic' | 'project' | 'profile';

export interface MemoryProvenance {
  sourceType: 'user_explicit' | 'tool_output' | 'web_research' | 'reflection';
  sourceRef?: string;
  observedAt: string;
  confidence: number;
  verified: boolean;
}

export interface MemoryRecord {
  memoryId: string;
  userId: string;
  projectId?: string;
  type: MemoryType;
  privacy: 'private' | 'shared';
  content: string;
  tags: string[];
  provenance: MemoryProvenance;
  supersededBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryQuery {
  userId: string;
  projectId?: string;
  types?: MemoryType[];
  semanticText?: string;
  keywords?: string[];
  minConfidence?: number;
  limit?: number;
}
