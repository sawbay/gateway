import { ConfigManagerV2 } from '../../services/config-manager-v2';

export namespace OneInchConfig {
  export interface NetworkConfig {
    apiKey: string;
    apiUrl: string;
  }

  export const config: NetworkConfig = {
    apiKey: ConfigManagerV2.getInstance().get('oneinch.apiKey') || '',
    apiUrl: ConfigManagerV2.getInstance().get('oneinch.apiUrl') || 'https://api.1inch.dev/fusion',
  };
}
