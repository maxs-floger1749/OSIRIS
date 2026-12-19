import { describe, expect, it } from 'vitest';
import { parseRssJobs } from '../automation/rss-freelance-adapter';
import { PostgresTaskStore, type PgQueryable } from '../storage/pg-store';

describe('parseRssJobs', () => {
  it('parses valid HTTPS RSS items and strips HTML', () => {
    const xml = `
      <rss><channel>
        <item>
          <title>TypeScript API Audit</title>
          <description><![CDATA[<p>Нужен аудит Next.js маршрутов</p>]]></description>
          <link>https://example.com/jobs/42</link>
          <pubDate>Tue, 15 Dec 2026 12:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;
    const jobs = parseRssJobs(xml, 'TestFeed', ['typescript']);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].title).toBe('TypeScript API Audit');
    expect(jobs[0].description).toContain('Нужен аудит Next.js маршрутов');
  });
});

describe('PostgresTaskStore', () => {
  it('executes parameterized SQL on save', async () => {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const mockDb: PgQueryable = {
      async query(sql, params) {
        calls.push({ sql, params });
        return { rows: [] };
      },
    };
    const store = new PostgresTaskStore(mockDb);
    await store.save({
      taskId: 't-1',
      userId: 'u-1',
      originDeviceId: 'd-1',
      originPlatform: 'android',
      inputMode: 'voice',
      prompt: 'Тест',
      status: 'queued',
      budget: { maxSteps: 5, maxToolCallsPerStep: 2, maxTotalTokens: 10000, timeoutMs: 30000, maxExternalRequests: 5 },
      grantedScopes: [],
      steps: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain('INSERT INTO assistant_tasks');
  });
});
