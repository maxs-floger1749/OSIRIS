import type { FreelanceJob, FreelanceSourceAdapter } from './freelance-agent';

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? decodeXml(m[1]) : '';
}

export function parseRssJobs(xml: string, sourceName: string, defaultSkills: string[]): FreelanceJob[] {
  const items = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  return items.map((block, idx) => {
    const title = extractTag(block, 'title');
    const description = extractTag(block, 'description').replace(/<[^>]+>/g, ' ').slice(0, 1500);
    const url = extractTag(block, 'link');
    const pubDate = extractTag(block, 'pubDate') || new Date().toISOString();
    const guid = extractTag(block, 'guid') || url || `${sourceName}-${idx}`;

    return {
      jobId: guid,
      source: sourceName,
      title,
      description,
      url,
      requiredSkills: defaultSkills,
      publishedAt: pubDate,
    };
  }).filter((j) => j.title.length > 0 && j.url.startsWith('https://'));
}

export class RssFreelanceSourceAdapter implements FreelanceSourceAdapter {
  constructor(
    public readonly sourceName: string,
    private readonly feedUrl: string,
    private readonly defaultSkills: string[],
  ) {
    if (!feedUrl.startsWith('https://')) {
      throw new Error('RSS feedUrl must use HTTPS');
    }
  }

  async fetchRecentJobs(limit = 10): Promise<FreelanceJob[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(this.feedUrl, { signal: controller.signal });
      if (!res.ok) return [];
      const xml = await res.text();
      return parseRssJobs(xml, this.sourceName, this.defaultSkills).slice(0, limit);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
