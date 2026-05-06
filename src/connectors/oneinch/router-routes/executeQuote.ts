import { Address, NativeOrdersFactory, NetworkEnum } from '@1inch/fusion-sdk';
import { Static } from '@sinclair/typebox';
import { BigNumber } from 'ethers';
import { FastifyPluginAsync } from 'fastify';

import { getEthereumChainConfig } from '../../../chains/ethereum/ethereum.config';
import { ExecuteQuoteRequestType, SwapExecuteResponseType } from '../../../schemas/router-schema';
import { httpErrors } from '../../../services/error-handler';
import { logger } from '../../../services/logger';
import { quoteCache } from '../../../services/quote-cache';
import { OneInch } from '../oneinch';
import { OneInchExecuteQuoteRequest, OneInchSwapExecuteResponse } from '../schemas';

async function executeQuote(
  walletAddress: string,
  network: string,
  quoteId: string,
): Promise<Static<typeof OneInchSwapExecuteResponse>> {
  logger.info(`[OneInch executeQuote] Executing quote ${quoteId} on ${network} for ${walletAddress}`);

  const cachedData = quoteCache.get(quoteId) as any;
  if (!cachedData) {
    throw httpErrors.notFound(`Quote ${quoteId} not found or expired`);
  }

  const { quote, request } = cachedData;
  const { fromToken, toToken, amount, amountStr, side } = request;

  const oneinch = await OneInch.getInstance(network);
  const ethereum = oneinch.ethereum;

  const sdk = await oneinch.getSDK(walletAddress);

  const isNative = fromToken.address.toLowerCase() === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

  // Check allowances for non-native tokens
  if (!isNative) {
    const contract = ethereum.getContract(fromToken.address, ethereum.provider);
    const routerAddress = '0x1111111254eeb25477b68fb85ed929f73a960582'; // 1inch router address used by fusion
    const allowanceValue = await ethereum.getERC20AllowanceByAddress(
      contract,
      walletAddress,
      routerAddress,
      fromToken.decimals,
    );
    const allowance = BigNumber.from(allowanceValue.value.toString());

    if (allowance.lt(amountStr)) {
      throw httpErrors.badRequest(
        `Insufficient allowance for ${fromToken.symbol}. ` +
          `Required: ${amountStr}, Current: ${allowance.toString()}. ` +
          `Please approve ${fromToken.symbol} to 1inch Router (${routerAddress})`,
      );
    }
  }

  try {
    const params = {
      fromTokenAddress: fromToken.address,
      toTokenAddress: toToken.address,
      amount: amountStr,
      walletAddress: walletAddress,
      source: 'hummingbot',
    };

    const preparedOrder = await sdk.createOrder(params);

    let info;
    let signature;

    if (isNative) {
      info = await sdk.submitNativeOrder(preparedOrder.order, new Address(walletAddress), preparedOrder.quoteId);

      // Execute on-chain transaction for native token
      const networkEnum = (sdk as any).network as NetworkEnum;
      const factory = NativeOrdersFactory.default(networkEnum);
      const call = factory.create(new Address(walletAddress), preparedOrder.order.build());

      const wallet = await ethereum.getWallet(walletAddress);
      const txRes = await wallet.sendTransaction({
        to: call.to.toString(),
        data: call.data,
        value: call.value,
      });

      signature = txRes.hash;
      logger.info(`[OneInch executeQuote] Native order submitted. TxHash: ${signature}, Order Hash: ${info.orderHash}`);
    } else {
      info = await sdk.submitOrder(preparedOrder.order, preparedOrder.quoteId);
      signature = info.orderHash; // We return order hash as signature for off-chain
      logger.info(`[OneInch executeQuote] Order submitted successfully. Order Hash: ${info.orderHash}`);
    }

    // Clean up cache
    quoteCache.delete(quoteId);

    return {
      signature,
      status: 0, // Pending
      orderHash: info.orderHash,
    };
  } catch (error: any) {
    logger.error(`[OneInch executeQuote] Failed to execute quote: ${error.message}`);
    if (error.statusCode) {
      throw error;
    }
    throw httpErrors.internalServerError(error.message || 'Failed to execute swap');
  }
}

export { executeQuote };

export const executeQuoteRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post<{
    Body: ExecuteQuoteRequestType;
    Reply: Static<typeof OneInchSwapExecuteResponse>;
  }>(
    '/execute-quote',
    {
      schema: {
        description: 'Execute a previously fetched quote from 1inch Fusion',
        tags: ['/connector/oneinch'],
        body: OneInchExecuteQuoteRequest,
        response: { 200: OneInchSwapExecuteResponse },
      },
    },
    async (request) => {
      try {
        const {
          walletAddress = getEthereumChainConfig().defaultWallet,
          network = getEthereumChainConfig().defaultNetwork,
          quoteId,
        } = request.body as typeof OneInchExecuteQuoteRequest._type;

        return await executeQuote(walletAddress, network, quoteId);
      } catch (e: any) {
        if (e.statusCode) throw e;
        logger.error('Error executing 1inch quote:', e);
        throw httpErrors.internalServerError(e.message || 'Internal server error');
      }
    },
  );
};

export default executeQuoteRoute;
