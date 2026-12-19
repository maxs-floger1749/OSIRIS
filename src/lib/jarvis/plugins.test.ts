import { describe, expect, it } from 'vitest';
import { authorizePluginInvocation, listPlugins } from './plugins';

describe('OSIRIS plugin registry', () => {
  it('lists built-in capabilities without claiming external accounts are connected', () => {
    const plugins = listPlugins();
    expect(plugins.map(plugin => plugin.id)).toContain('osiris.global-map');
    expect(plugins.every(plugin => plugin.source === 'builtin' && plugin.connected)).toBe(true);
    expect(plugins.some(plugin => plugin.source === 'external')).toBe(false);
  });

  it('denies permissions that were not granted', () => {
    expect(authorizePluginInvocation({
      pluginId: 'external.calendar',
      requested: ['network_access'],
      granted: [],
      userApproved: false,
    })).toEqual({ allowed: false, reason: 'permission_not_granted' });
  });

  it('requires fresh user approval for memory writes and device control', () => {
    expect(authorizePluginInvocation({
      pluginId: 'external.home',
      requested: ['device_control'],
      granted: ['device_control'],
      userApproved: false,
    }).reason).toBe('approval_required');
    expect(authorizePluginInvocation({
      pluginId: 'external.home',
      requested: ['device_control'],
      granted: ['device_control'],
      userApproved: true,
    }).allowed).toBe(true);
  });

  it('allows a granted read-only plugin without elevated approval', () => {
    expect(authorizePluginInvocation({
      pluginId: 'external.weather',
      requested: ['network_access'],
      granted: ['network_access'],
      userApproved: false,
    }).allowed).toBe(true);
  });
});
