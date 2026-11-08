// Plugin contract — every major feature is a toggleable plugin.
// Core must boot even if all optional plugins are disabled.
export type PluginLifecycle = 'register' | 'boot' | 'shutdown';

export interface PluginConfigSchema {
  [key: string]: { type: 'string' | 'number' | 'boolean'; required?: boolean; default?: unknown };
}

export interface PlatformPlugin {
  id: string; // e.g. 'payments-stripe', 'gifting', 'influencer', 'ai-chat', 'pack-hindu'
  version: string;
  enabledByDefault: boolean;
  configSchema?: PluginConfigSchema;
  hooks?: {
    onOrderPaid?: (orderId: string) => Promise<void>;
    onInviteViewed?: (linkId: string) => Promise<void>;
    onGiftReceived?: (giftId: string) => Promise<void>;
  };
  // Feature-flag gate checked at runtime
  flag?: string;
}

export const CORE_PLUGINS: PlatformPlugin[] = [
  { id: 'core-templates', version: '1.0.0', enabledByDefault: true },
  { id: 'core-invites', version: '1.0.0', enabledByDefault: true },
  { id: 'payments-stripe', version: '1.0.0', enabledByDefault: true, flag: 'payments.stripe' },
  { id: 'payments-razorpay', version: '1.0.0', enabledByDefault: true, flag: 'payments.razorpay' },
  { id: 'gifting', version: '1.0.0', enabledByDefault: true, flag: 'gifting.enabled' },
  { id: 'influencer', version: '1.0.0', enabledByDefault: true, flag: 'influencer.enabled' },
  { id: 'ads', version: '1.0.0', enabledByDefault: true, flag: 'ads.enabled' },
  { id: 'offers', version: '1.0.0', enabledByDefault: true, flag: 'offers.enabled' },
  { id: 'ai-suite', version: '1.0.0', enabledByDefault: true, flag: 'ai.enabled' },
  { id: 'pack-hindu', version: '1.0.0', enabledByDefault: true, flag: 'packs.hindu' },
  { id: 'pack-nikah', version: '1.0.0', enabledByDefault: true, flag: 'packs.nikah' },
  { id: 'pack-christian', version: '1.0.0', enabledByDefault: true, flag: 'packs.christian' },
  { id: 'pack-sikh', version: '1.0.0', enabledByDefault: true, flag: 'packs.sikh' },
];
