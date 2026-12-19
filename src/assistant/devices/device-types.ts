export type DeviceTransport = 'ble' | 'wifi' | 'usb' | 'serial' | 'ssh' | 'http' | 'mqtt';
export type DeviceFamily = 'microcontroller' | 'android' | 'computer' | 'router' | 'iot' | 'unknown';
export type DeviceOperation = 'discover' | 'inspect' | 'configure' | 'build_firmware' | 'flash_firmware' | 'reboot' | 'read_telemetry';

export interface DeviceDescriptor {
  id: string; name: string; manufacturer?: string; model?: string; family: DeviceFamily;
  transports: DeviceTransport[]; capabilities: DeviceOperation[]; firmwareVersion?: string;
  metadata?: Record<string, string>;
}
export interface DeviceFirmwareArtifact {
  id: string; deviceId: string; format: string; version: string; sha256: string;
  sizeBytes: number; compatibility: string[]; createdAt: string; verified: boolean; downloadRef?: string;
}
export interface DeviceConnection {
  device: DeviceDescriptor; connected: boolean; transport: DeviceTransport; connectedAt?: string;
}
export interface DeviceOperationContext {
  userId: string; taskId: string; signal: AbortSignal; grantedScopes: string[];
  /** True only after a fresh owner confirmation for this exact operation. */
  explicitApproval?: boolean;
}
export interface DeviceAdapter {
  readonly id: string; readonly transports: readonly DeviceTransport[];
  discover(signal: AbortSignal): Promise<DeviceDescriptor[]>;
  inspect(deviceId: string, signal: AbortSignal): Promise<DeviceDescriptor>;
  connect(deviceId: string, transport: DeviceTransport, signal: AbortSignal): Promise<DeviceConnection>;
  disconnect(deviceId: string, signal: AbortSignal): Promise<void>;
  configure?(deviceId: string, settings: Record<string, unknown>, context: DeviceOperationContext): Promise<void>;
  buildFirmware?(deviceId: string, source: string, context: DeviceOperationContext): Promise<DeviceFirmwareArtifact>;
  flashFirmware?(deviceId: string, artifact: DeviceFirmwareArtifact, context: DeviceOperationContext): Promise<void>;
  reboot?(deviceId: string, context: DeviceOperationContext): Promise<void>;
}
export interface DeviceOperationPolicy { requiredScope: string; requiresFreshApproval: boolean; }
export const DEVICE_OPERATION_POLICY: Record<DeviceOperation, DeviceOperationPolicy> = {
  discover: { requiredScope: 'device:discover', requiresFreshApproval: false },
  inspect: { requiredScope: 'device:read', requiresFreshApproval: false },
  read_telemetry: { requiredScope: 'device:read', requiresFreshApproval: false },
  configure: { requiredScope: 'device:configure', requiresFreshApproval: true },
  build_firmware: { requiredScope: 'device:build', requiresFreshApproval: false },
  flash_firmware: { requiredScope: 'device:flash', requiresFreshApproval: true },
  reboot: { requiredScope: 'device:control', requiresFreshApproval: true },
};
