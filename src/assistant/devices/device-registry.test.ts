import { describe, expect, it } from 'vitest';
import { DeviceRegistry } from './device-registry';
import type { DeviceAdapter, DeviceOperationContext } from './device-types';
const adapter: DeviceAdapter = {
  id: 'mock-ble', transports: ['ble'],
  async discover() { return [{ id: 'dev-1', name: 'Board', family: 'microcontroller', transports: ['ble'], capabilities: ['inspect'] }]; },
  async inspect() { return { id: 'dev-1', name: 'Board', family: 'microcontroller', transports: ['ble'], capabilities: ['inspect'] }; },
  async connect(deviceId, transport) { return { device: await this.inspect(deviceId, new AbortController().signal), connected: true, transport }; },
  async disconnect() {},
};
const context = (overrides: Partial<DeviceOperationContext> = {}): DeviceOperationContext => ({
  userId: 'owner', taskId: 'task-1', signal: new AbortController().signal, grantedScopes: [], ...overrides,
});
describe('DeviceRegistry', () => {
  it('registers adapters and discovers devices', async () => {
    const registry = new DeviceRegistry(); registry.register(adapter);
    expect(registry.listAdapters()).toEqual([{ id: 'mock-ble', transports: ['ble'] }]);
    expect((await registry.discover(new AbortController().signal))[0].id).toBe('dev-1');
  });
  it('rejects duplicate adapters', () => {
    const registry = new DeviceRegistry(); registry.register(adapter);
    expect(() => registry.register(adapter)).toThrow('already registered');
  });
  it('requires scope for device operations', () => {
    expect(() => new DeviceRegistry().assertOperationAllowed('inspect', context())).toThrow('device:read');
  });
  it('requires fresh owner approval for device writes and control', () => {
    const registry = new DeviceRegistry();
    expect(() => registry.assertOperationAllowed('configure', context({ grantedScopes: ['device:configure'] }))).toThrow('Fresh owner approval');
    expect(() => registry.assertOperationAllowed('configure', context({ grantedScopes: ['device:configure'], explicitApproval: true }))).not.toThrow();
  });
  it('blocks unverified or malformed firmware before flashing', () => {
    const registry = new DeviceRegistry();
    const artifact = { id: 'fw-1', deviceId: 'dev-1', format: 'bin', version: '1', sha256: 'bad', sizeBytes: 10, compatibility: ['esp32'], createdAt: new Date().toISOString(), verified: false };
    const approved = context({ grantedScopes: ['device:flash'], explicitApproval: true });
    expect(() => registry.assertOperationAllowed('flash_firmware', approved, artifact)).toThrow('verified');
    expect(() => registry.assertOperationAllowed('flash_firmware', approved, { ...artifact, verified: true })).toThrow('SHA-256');
    expect(() => registry.assertOperationAllowed('flash_firmware', approved, { ...artifact, verified: true, sha256: 'a'.repeat(64) })).not.toThrow();
  });
});
