import type { IntelligenceOrchestrator } from '../core/orchestrator';
import type { ApprovalRequest } from '../core/task-types';

export interface TelegramBotConfig {
  botToken: string;
  allowedUserId: number;
  osirisUserId: string;
  deviceId: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: { id: number };
    chat: { id: number };
    text?: string;
  };
  callback_query?: {
    id: string;
    from: { id: number };
    message?: { chat: { id: number } };
    data?: string;
  };
}

export class TelegramControlBot {
  private running = false;
  private offset = 0;

  constructor(
    private readonly config: TelegramBotConfig,
    private readonly orchestrator: IntelligenceOrchestrator,
  ) {}

  private async api(method: string, payload: Record<string, unknown>): Promise<any> {
    const res = await fetch(`https://api.telegram.org/bot${this.config.botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Telegram API ${method} HTTP ${res.status}`);
    return res.json();
  }

  async sendApprovalCard(chatId: number, approval: ApprovalRequest): Promise<void> {
    const text = [
      `Требуется подтверждение (${approval.riskLevel}):`,
      approval.actionTitle,
      approval.summary,
    ].join('\n');

    await this.api('sendMessage', {
      chat_id: chatId,
      text,
      reply_markup: {
        inline_keyboard: [
          [
            { text: 'Разрешить', callback_data: `approve:${approval.approvalId}` },
            { text: 'Отклонить', callback_data: `reject:${approval.approvalId}` },
          ],
        ],
      },
    });
  }

  async handleUpdate(update: TelegramUpdate): Promise<'ignored' | 'handled'> {
    if (update.callback_query) {
      const cb = update.callback_query;
      if (cb.from.id !== this.config.allowedUserId) return 'ignored';
      const [action, approvalId] = (cb.data ?? '').split(':');
      if ((action === 'approve' || action === 'reject') && approvalId) {
        const decision = action === 'approve' ? 'approved' : 'rejected';
        const task = await this.orchestrator.resolveApproval(approvalId, decision, this.config.deviceId);
        await this.api('answerCallbackQuery', { callback_query_id: cb.id, text: `Статус: ${task.status}` });
        if (cb.message?.chat.id) {
          await this.api('sendMessage', {
            chat_id: cb.message.chat.id,
            text: `Задача ${task.taskId}: ${task.resultSummary ?? task.status}`,
          });
        }
      }
      return 'handled';
    }

    const msg = update.message;
    if (!msg || msg.from?.id !== this.config.allowedUserId || !msg.text) {
      return 'ignored';
    }

    const text = msg.text.trim();
    if (text === '/start' || text === '/help') {
      await this.api('sendMessage', {
        chat_id: msg.chat.id,
        text: 'OSIRIS на связи. Напишите любую задачу — я поставлю её в очередь и пришлю результат или запрос на подтверждение.',
      });
      return 'handled';
    }

    const task = await this.orchestrator.submitTask({
      userId: this.config.osirisUserId,
      originDeviceId: this.config.deviceId,
      originPlatform: 'android',
      inputMode: 'text',
      prompt: text,
      grantedScopes: ['memory:read', 'osint:read', 'git:write'],
    });

    await this.api('sendMessage', {
      chat_id: msg.chat.id,
      text: `Принято в работу (${task.taskId}). Запускаю выполнение...`,
    });

    const result = await this.orchestrator.runTask(task.taskId);
    if (result.status === 'awaiting_approval' && result.pendingApproval) {
      await this.sendApprovalCard(msg.chat.id, result.pendingApproval);
    } else {
      await this.api('sendMessage', {
        chat_id: msg.chat.id,
        text: `Статус: ${result.status}\n${result.resultSummary ?? ''}`,
      });
    }
    return 'handled';
  }

  async startPolling(): Promise<void> {
    this.running = true;
    while (this.running) {
      try {
        const data = await this.api('getUpdates', { offset: this.offset, timeout: 25 });
        const updates: TelegramUpdate[] = Array.isArray(data.result) ? data.result : [];
        for (const u of updates) {
          this.offset = Math.max(this.offset, u.update_id + 1);
          await this.handleUpdate(u);
        }
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  stop(): void {
    this.running = false;
  }
}
