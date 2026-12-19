/**
 * OSIRIS plugin contract and permission gate.
 *
 * Descriptors are metadata, not claims that a third-party account is
 * connected. External plugins must be registered by trusted server code and
 * receive only the permissions explicitly granted to them.
 */
export const PLUGIN_PERMISSIONS = [
  'read_context',
  'network_access',
  'write_memory',
  'device_control',
] as const;
export type PluginPermission = (typeof PLUGIN_PERMISSIONS)[number];

export interface PluginDescriptor {
  id: string;
  name: string;
  description: string;
  source: 'builtin' | 'external';
  permissions: PluginPermission[];
  enabled: boolean;
  connected: boolean;
}

export interface PluginInvocation {
  pluginId: string;
  requested: PluginPermission[];
  granted: PluginPermission[];
  userApproved: boolean;
}

const HIGH_IMPACT = new Set<PluginPermission>(['write_memory', 'device_control']);

export const BUILTIN_PLUGINS: readonly PluginDescriptor[] = [
  {
    id: 'osiris.global-map',
    name: 'Global Intelligence Map',
    description: 'Search and display supported live geospatial layers and map entities.',
    source: 'builtin',
    permissions: ['read_context'],
    enabled: true,
    connected: true,
  },
  {
    id: 'osiris.web-research',
    name: 'Web Research',
    description: 'Retrieve external sources when the user explicitly enables web access.',
    source: 'builtin',
    permissions: ['network_access'],
    enabled: true,
    connected: true,
  },
  {
    id: 'osiris.knowledge',
    name: 'Knowledge and Memory',
    description: 'Read approved context; memory writes require an explicit permission grant.',
    source: 'builtin',
    permissions: ['read_context', 'write_memory'],
    enabled: true,
    connected: true,
  },
  {
    id: 'osiris.voice',
    name: 'Voice Interface',
    description: 'Browser speech recognition and speech synthesis where supported.',
    source: 'builtin',
    permissions: ['read_context'],
    enabled: true,
    connected: true,
  },
];

export function listPlugins(): PluginDescriptor[] {
  return BUILTIN_PLUGINS.map(plugin => ({ ...plugin, permissions: [...plugin.permissions] }));
}

/**
 * Deny-by-default permission check. Sensitive actions require both a granted
 * scope and a fresh user approval; a plugin cannot grant itself permissions.
 */
export function authorizePluginInvocation(call: PluginInvocation): {
  allowed: boolean;
  reason: 'allowed' | 'unknown_permission' | 'permission_not_granted' | 'approval_required';
} {
  const requested = new Set(call.requested);
  if ([...requested].some(permission => !PLUGIN_PERMISSIONS.includes(permission))) {
    return { allowed: false, reason: 'unknown_permission' };
  }
  if ([...requested].some(permission => !call.granted.includes(permission))) {
    return { allowed: false, reason: 'permission_not_granted' };
  }
  if ([...requested].some(permission => HIGH_IMPACT.has(permission)) && !call.userApproved) {
    return { allowed: false, reason: 'approval_required' };
  }
  return { allowed: true, reason: 'allowed' };
}
