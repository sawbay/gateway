import { FusionSDK, NetworkEnum, PrivateKeyProviderConnector, Web3Like } from '@1inch/fusion-sdk';
import { providers } from 'ethers';

import { Ethereum } from '../../chains/ethereum/ethereum';
import { logger } from '../../services/logger';

import { OneInchConfig } from './oneinch.config';

export class OneInch {
  private static _instances: { [network: string]: OneInch } = {};
  private _ethereum: Ethereum | undefined;
  private _network: string;
  private _sdkInstances: { [walletAddress: string]: FusionSDK } = {};

  private constructor(network: string) {
    this._network = network;
  }

  public static async getInstance(network: string): Promise<OneInch> {
    if (!OneInch._instances[network]) {
      const instance = new OneInch(network);
      instance._ethereum = await Ethereum.getInstance(network);
      OneInch._instances[network] = instance;
    }
    return OneInch._instances[network];
  }

  private _getFusionNetwork(chainId: number): NetworkEnum {
    switch (chainId) {
      case 1:
        return NetworkEnum.ETHEREUM;
      case 56:
        return NetworkEnum.BINANCE;
      case 137:
        return NetworkEnum.POLYGON;
      case 10:
        return NetworkEnum.OPTIMISM;
      case 42161:
        return NetworkEnum.ARBITRUM;
      case 43114:
        return NetworkEnum.AVALANCHE;
      // Note: BASE support in NetworkEnum might require updating @1inch/fusion-sdk if BASE is missing.
      // Based on docs and errors, BASE might not be natively an enum or might need to use its ID directly
      // Fallback for custom or newer chains supported by Fusion SDK: 8453 as NetworkEnum
      case 8453:
        return 8453 as unknown as NetworkEnum;
      default:
        throw new Error(`Unsupported chain ID for 1inch Fusion: ${chainId}`);
    }
  }

  public async getSDK(walletAddress: string): Promise<FusionSDK> {
    if (!this._ethereum) {
      throw new Error('Ethereum instance not initialized');
    }
    const checksumAddress = this._ethereum.provider.formatter.address(walletAddress);
    if (!this._sdkInstances[checksumAddress]) {
      const wallet = await this._ethereum.getWallet(checksumAddress);
      const privateKey = wallet.privateKey;

      const rpcProvider = this._ethereum.provider as providers.StaticJsonRpcProvider;

      const ethersProviderConnector: Web3Like = {
        eth: {
          call(transactionConfig): Promise<string> {
            return rpcProvider.send('eth_call', [transactionConfig, 'latest']);
          },
        },
        extend(): void {},
      };

      const connector = new PrivateKeyProviderConnector(privateKey, ethersProviderConnector);

      this._sdkInstances[checksumAddress] = new FusionSDK({
        url: OneInchConfig.config.apiUrl,
        network: this._getFusionNetwork(this._ethereum.chainId),
        blockchainProvider: connector,
        authKey: OneInchConfig.config.apiKey,
      });
    }

    return this._sdkInstances[checksumAddress];
  }

  public getSDKForQuote(): FusionSDK {
    if (!this._ethereum) {
      throw new Error('Ethereum instance not initialized');
    }
    return new FusionSDK({
      url: OneInchConfig.config.apiUrl,
      network: this._getFusionNetwork(this._ethereum.chainId),
      authKey: OneInchConfig.config.apiKey,
    });
  }

  public get ethereum(): Ethereum {
    if (!this._ethereum) {
      throw new Error('Ethereum instance not initialized');
    }
    return this._ethereum;
  }
}
