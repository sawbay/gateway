import { Static } from '@sinclair/typebox';
import { BigNumber } from 'ethers';
import { computeAddress, formatUnits, parseUnits } from 'ethers/lib/utils';
import { FastifyPluginAsync } from 'fastify';
import { v4 as uuidv4 } from 'uuid';

import { getEthereumChainConfig } from '../../../chains/ethereum/ethereum.config';
import { QuoteSwapRequestType } from '../../../schemas/router-schema';
import { httpErrors } from '../../../services/error-handler';
import { logger } from '../../../services/logger';
import { quoteCache } from '../../../services/quote-cache';
import { sanitizeErrorMessage } from '../../../services/sanitize';
import { OneInch } from '../oneinch';
import { OneInchQuoteSwapRequest, OneInchQuoteSwapResponse } from '../schemas';

async function quoteSwap(
  network: string,
  walletAddress: string | undefined,
  baseToken: string,
  quoteToken: string,
  amount: number,
  side: 'BUY' | 'SELL',
): Promise<Static<typeof OneInchQuoteSwapResponse>> {
  logger.info(`[OneInch quoteSwap] ${baseToken}/${quoteToken} ${side} ${amount} on ${network}`);
  logger.debug(`[OneInch quoteSwap] Wallet: ${walletAddress || 'not provided'}`);

  const oneinch = await OneInch.getInstance(network);
  const ethereum = oneinch.ethereum;

  const baseTokenInfo = await ethereum.getToken(baseToken);
  const quoteTokenInfo = await ethereum.getToken(quoteToken);

  if (!baseTokenInfo || !quoteTokenInfo) {
    const missingToken = !baseTokenInfo ? baseToken : quoteToken;
    logger.error(`[OneInch quoteSwap] Token not found: ${missingToken}`);
    throw httpErrors.notFound(sanitizeErrorMessage('Token not found: {}', missingToken));
  }

  // Determine input/output based on side
  const exactIn = side === 'SELL';
  if (!exactIn) {
    throw httpErrors.badRequest('1inch Fusion only supports exact input (SELL) orders currently.');
  }

  const fromToken = baseTokenInfo;
  const toToken = quoteTokenInfo;

  // Convert amount to base units
  const amountStr = parseUnits(amount.toString(), fromToken.decimals).toString();

  // Address used for quotes when wallet is not provided
  const dummyAddress = '0x0000000000000000000000000000000000000001';
  const effectiveWalletAddress = walletAddress || dummyAddress;

  const sdk = oneinch.getSDKForQuote();

  const params = {
    fromTokenAddress: fromToken.address,
    toTokenAddress: toToken.address,
    amount: amountStr,
    walletAddress: effectiveWalletAddress,
    source: 'hummingbot',
  };

  const quote = await sdk.getQuote(params);

  // Generate unique quote ID
  const quoteId = uuidv4();

  const preset = quote.presets[quote.recommendedPreset];
  const auctionStartAmountStr = preset.auctionStartAmount;
  const auctionEndAmountStr = preset.auctionEndAmount;

  const auctionStartAmount = parseFloat(formatUnits(auctionStartAmountStr, toToken.decimals));
  const auctionEndAmount = parseFloat(formatUnits(auctionEndAmountStr, toToken.decimals));

  const minAmountOut = auctionEndAmount; // The worst case scenario is the end amount

  const price = auctionStartAmount / amount;

  const cachedQuote = {
    quote: quote,
    request: {
      network,
      walletAddress,
      baseTokenInfo,
      quoteTokenInfo,
      fromToken,
      toToken,
      amount,
      side,
      amountStr,
    },
  };

  quoteCache.set(quoteId, cachedQuote);

  return {
    quoteId,
    tokenIn: fromToken.address,
    tokenOut: toToken.address,
    amountIn: amount,
    amountOut: auctionStartAmount,
    price,
    priceImpactPct: 0, // Fusion mode doesn't easily expose price impact without deeper analysis
    minAmountOut,
    maxAmountIn: amount,
    fusionPreset: quote.recommendedPreset,
    auctionStartAmount,
    auctionEndAmount,
  };
}

export { quoteSwap };

export const quoteSwapRoute: FastifyPluginAsync = async (fastify) => {
  const chainConfig = getEthereumChainConfig();

  fastify.get<{
    Querystring: QuoteSwapRequestType;
    Reply: Static<typeof OneInchQuoteSwapResponse>;
  }>(
    '/quote-swap',
    {
      schema: {
        description: 'Get an executable swap quote from 1inch Fusion Mode',
        tags: ['/connector/oneinch'],
        querystring: OneInchQuoteSwapRequest,
        response: { 200: OneInchQuoteSwapResponse },
      },
    },
    async (request) => {
      try {
        const {
          network = chainConfig.defaultNetwork,
          walletAddress = chainConfig.defaultWallet,
          baseToken,
          quoteToken,
          amount,
          side,
        } = request.query as typeof OneInchQuoteSwapRequest._type;

        return await quoteSwap(network, walletAddress, baseToken, quoteToken, amount, side as 'BUY' | 'SELL');
      } catch (e: any) {
        if (e.statusCode) throw e;
        logger.error('Error getting 1inch quote:', e);
        throw httpErrors.internalServerError(e.message || 'Internal server error');
      }
    },
  );
};

export default quoteSwapRoute;
