export type VisionDisplayMode = 'minimal' | 'navigation' | 'context' | 'device_status';

export interface VisionDisplayCard {
  id: string;
  title: string;
  body: string;
  mode: VisionDisplayMode;
  expiresAt?: string;
}

export interface VisionPrivacyState {
  cameraPermissionGranted: boolean;
  visibleCaptureIndicator: boolean;
  userRequestedCapture: boolean;
}

export function canUseVisionCamera(state: VisionPrivacyState): boolean {
  return state.cameraPermissionGranted && state.visibleCaptureIndicator && state.userRequestedCapture;
}
