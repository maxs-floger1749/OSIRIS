import type { ToolContract, ToolContext, ToolResult } from '../tools/tool-contract';

export class ToolRegistry {
  private readonly tools = new Map<string, ToolContract<any, any>>();

  register<TIn, TOut>(tool: ToolContract<TIn, TOut>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool already registered: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
  }

  get(name: string): ToolContract<any, any> | undefined {
    return this.tools.get(name);
  }

  list(): Array<Pick<ToolContract<any, any>, 'name' | 'domain' | 'description' | 'riskLevel' | 'requiredScopes'>> {
    return Array.from(this.tools.values()).map(({ name, domain, description, riskLevel, requiredScopes }) => ({
      name,
      domain,
      description,
      riskLevel,
      requiredScopes,
    }));
  }

  hasRequiredScopes(tool: ToolContract<any, any>, grantedScopes: string[]): boolean {
    const granted = new Set(grantedScopes);
    return tool.requiredScopes.every((scope) => granted.has(scope));
  }

  async executeWithTimeout<TIn, TOut>(
    name: string,
    input: TIn,
    ctx: ToolContext,
  ): Promise<ToolResult<TOut>> {
    const tool = this.tools.get(name);
    if (!tool) {
      return {
        ok: false,
        untrustedExternalData: false,
        errorCode: 'TOOL_NOT_FOUND',
        errorMessage: `Unknown tool: ${name}`,
      };
    }

    if (!this.hasRequiredScopes(tool, ctx.grantedScopes)) {
      return {
        ok: false,
        untrustedExternalData: false,
        errorCode: 'INSUFFICIENT_SCOPE',
        errorMessage: `Missing required scopes for ${name}`,
      };
    }

    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    ctx.abortSignal.addEventListener('abort', onParentAbort, { once: true });

    const timer = setTimeout(() => controller.abort(), tool.timeoutMs);
    try {
      return await tool.execute(input, { ...ctx, abortSignal: controller.signal });
    } catch (err) {
      return {
        ok: false,
        untrustedExternalData: false,
        errorCode: controller.signal.aborted ? 'TOOL_ABORTED_OR_TIMEOUT' : 'TOOL_EXECUTION_ERROR',
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    } finally {
      clearTimeout(timer);
      ctx.abortSignal.removeEventListener('abort', onParentAbort);
    }
  }
}
