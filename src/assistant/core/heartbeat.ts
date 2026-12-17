import type { CreateTaskInput, IntelligenceOrchestrator } from './orchestrator';

export interface HeartbeatCheck {
  id: string;
  intervalMs: number;
  evaluate(): Promise<Omit<CreateTaskInput, 'originDeviceId' | 'originPlatform' | 'inputMode'> | null>;
}

export class HeartbeatEngine {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly lastRun = new Map<string, number>();
  private running = false;

  constructor(
    private readonly orchestrator: IntelligenceOrchestrator,
    private readonly checks: HeartbeatCheck[],
    private readonly systemDeviceId = '00000000-0000-0000-0000-000000000001',
  ) {}

  start(tickMs = 60_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, tickMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(nowMs = Date.now()): Promise<string[]> {
    if (this.running) return [];
    this.running = true;
    const spawnedTaskIds: string[] = [];

    try {
      for (const check of this.checks) {
        const prev = this.lastRun.get(check.id) ?? 0;
        if (nowMs - prev < check.intervalMs) continue;

        this.lastRun.set(check.id, nowMs);
        const taskSpec = await check.evaluate();
        if (!taskSpec) continue;

        const task = await this.orchestrator.submitTask({
          ...taskSpec,
          originDeviceId: this.systemDeviceId,
          originPlatform: 'web',
          inputMode: 'text',
        });
        spawnedTaskIds.push(task.taskId);
        void this.orchestrator.runTask(task.taskId);
      }
      return spawnedTaskIds;
    } finally {
      this.running = false;
    }
  }
}
