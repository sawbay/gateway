import { Static } from '@sinclair/typebox';
import { FastifyPluginAsync } from 'fastify';

import { ExecuteSwapRequestType, SwapExecuteResponseType } from '../../../schemas/router-schema';
import { httpErrors } from '../../../services/error-handler';
import { logger } from '../../../services/logger';
import { OneInchExecuteSwapRequest, OneInchSwapExecuteResponse } from '../schemas';

import { executeQuote } from './executeQuote';
import { quoteSwap } from './quoteSwap';

async function executeSwap(
  walletAddress: string,
  network: string,
  baseToken: string,
  quoteToken: string,
  amount: number,
  side: 'BUY' | 'SELL',
): Promise<Static<typeof OneInchSwapExecuteResponse>> {
  try {
    logger.info(`Executing 1inch swap: ${amount} ${baseToken} ${side} for ${quoteToken}`);

    // Step 1: Get quote
    const quoteResponse = await quoteSwap(network, walletAddress, baseToken, quoteToken, amount, side);

    // Step 2: Execute the quote
    const executeResponse = await executeQuote(walletAddress, network, quoteResponse.quoteId);

    return executeResponse;
  } catch (error: any) {
    if (error.statusCode) {
      throw error;
    }
    logger.error(`Failed to execute 1inch swap: ${error.message}`);
    throw httpErrors.internalServerError(error.message || 'Failed to execute swap');
  }
}

export { executeSwap };

export const executeSwapRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post<{
    Body: ExecuteSwapRequestType;
    Reply: Static<typeof OneInchSwapExecuteResponse>;
  }>(
    '/execute-swap',
    {
      schema: {
        description: 'Quote and execute a token swap on 1inch Fusion in one step',
        tags: ['/connector/oneinch'],
        body: OneInchExecuteSwapRequest,
        response: { 200: OneInchSwapExecuteResponse },
      },
    },
    async (request) => {
      try {
        const { walletAddress, network, baseToken, quoteToken, amount, side } =
          request.body as typeof OneInchExecuteSwapRequest._type;

        if (!walletAddress) {
          throw httpErrors.badRequest('walletAddress is required for executing swap');
        }

        return await executeSwap(
          walletAddress,
          network || 'mainnet',
          baseToken,
          quoteToken,
          amount,
          side as 'BUY' | 'SELL',
        );
      } catch (e: any) {
        if (e.statusCode) throw e;
        logger.error('Error executing 1inch swap:', e);
        throw httpErrors.internalServerError(e.message || 'Internal server error');
      }
    },
  );
};

export default executeSwapRoute;
