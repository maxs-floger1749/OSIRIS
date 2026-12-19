export type IntegrationTransport = 'local_http' | 'webhook' | 'mqtt' | 'bluetooth' | 'usb' | 'ssh' | 'oauth_api';
export interface IntegrationCapability { id: string; provider: string; transport: IntegrationTransport; scopes: string[]; localFirst: boolean; requiresConsent: boolean; enabled: boolean; }
export interface IntegrationHealth { capabilityId: string; status: 'healthy' | 'degraded' | 'offline' | 'unknown'; checkedAt: string; detail?: string; }
export class CapabilityRegistry {
 private readonly capabilities = new Map<string, IntegrationCapability>(); private readonly health = new Map<string, IntegrationHealth>();
 register(capability: IntegrationCapability): void { if (!capability.id.trim() || !capability.provider.trim()) throw new Error('Capability id and provider are required.'); if (this.capabilities.has(capability.id)) throw new Error(`Capability already registered: ${capability.id}`); this.capabilities.set(capability.id, { ...capability, scopes: [...capability.scopes] }); }
 list(): IntegrationCapability[] { return [...this.capabilities.values()].map(item => ({ ...item, scopes: [...item.scopes] })); }
 updateHealth(health: IntegrationHealth): void { if (!this.capabilities.has(health.capabilityId)) throw new Error('Unknown capability.'); if (!Number.isFinite(Date.parse(health.checkedAt))) throw new Error('Health timestamp is invalid.'); this.health.set(health.capabilityId, { ...health }); }
 getHealth(id: string): IntegrationHealth | undefined { const value = this.health.get(id); return value ? { ...value } : undefined; }
 canInvoke(id: string, grantedScopes: string[], consentGranted: boolean): boolean { const capability = this.capabilities.get(id); return Boolean(capability?.enabled && capability.scopes.every(scope => grantedScopes.includes(scope)) && (!capability.requiresConsent || consentGranted)); }
}
