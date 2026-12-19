import type { DeviceAdapter, DeviceDescriptor, DeviceFirmwareArtifact, DeviceOperationContext, DeviceTransport } from './device-types';

export class DeviceRegistry {
  private readonly adapters = new Map<string, DeviceAdapter>();
  register(adapter: DeviceAdapter): void {
    if (!adapter.id.trim()) throw new Error('Device adapter id is required');
    if (this.adapters.has(adapter.id)) throw new Error(`Device adapter already registered: ${adapter.id}`);
    this.adapters.set(adapter.id, adapter);
  }
  listAdapters(): Array<{ id: string; transports: DeviceTransport[] }> {
    return [...this.adapters.values()].map((adapter) => ({ id: adapter.id, transports: [...adapter.transports] }));
  }
  async discover(signal: AbortSignal): Promise<DeviceDescriptor[]> {
    const results = await Promise.all([...this.adapters.values()].map((adapter) => adapter.discover(signal)));
    const unique = new Map<string, DeviceDescriptor>();
    for (const device of results.flat()) {
      if (!device.id || !device.name) continue;
      const previous = unique.get(device.id);
      unique.set(device.id, previous
        ? { ...previous, transports: [...new Set([...previous.transports, ...device.transports])], capabilities: [...new Set([...previous.capabilities, ...device.capabilities])] }
        : device);
    }
    return [...unique.values()];
  }
  getAdapter(id: string): DeviceAdapter | undefined { return this.adapters.get(id); }
  assertOperationAllowed(
    operation: 'inspect' | 'configure' | 'build_firmware' | 'flash_firmware' | 'reboot' | 'read_telemetry',
    context: DeviceOperationContext, artifact?: DeviceFirmwareArtifact,
  ): void {
    const requiredScope = {
      inspect: 'device:read', read_telemetry: 'device:read', configure: 'device:configure',
      build_firmware: 'device:build', flash_firmware: 'device:flash', reboot: 'device:control',
    }[operation];
    if (!context.grantedScopes.includes(requiredScope)) throw new Error(`Missing required scope: ${requiredScope}`);
    if (['configure', 'flash_firmware', 'reboot'].includes(operation) && context.explicitApproval !== true) {
      throw new Error(`Fresh owner approval is required for ${operation}`);
    }
    if (operation === 'flash_firmware') {
      if (!artifact || !artifact.verified) throw new Error('Firmware artifact must be verified before flashing');
      if (!/^[a-f0-9]{64}$/i.test(artifact.sha256)) throw new Error('Firmware artifact SHA-256 is invalid');
      if (!Number.isSafeInteger(artifact.sizeBytes) || artifact.sizeBytes <= 0) throw new Error('Firmware artifact size is invalid');
    }
  }
}
