import { describe, expect, it } from 'vitest';
import { CapabilityRegistry } from './capability-registry';
describe('capability registry', () => {
 it('requires enabled capability, scopes and consent', () => { const registry = new CapabilityRegistry(); registry.register({ id: 'calendar.read', provider: 'local', transport: 'local_http', scopes: ['calendar:read'], localFirst: true, requiresConsent: true, enabled: true }); expect(registry.canInvoke('calendar.read', ['calendar:read'], false)).toBe(false); expect(registry.canInvoke('calendar.read', ['calendar:read'], true)).toBe(true); expect(registry.canInvoke('calendar.read', [], true)).toBe(false); });
 it('rejects duplicate registrations', () => { const registry = new CapabilityRegistry(); const item = { id: 'x', provider: 'local', transport: 'usb' as const, scopes: [], localFirst: true, requiresConsent: false, enabled: true }; registry.register(item); expect(() => registry.register(item)).toThrow(); });
});
