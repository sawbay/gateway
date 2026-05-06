import { OrderStatus } from '@1inch/fusion-sdk';
import { Static } from '@sinclair/typebox';
import { FastifyPluginAsync } from 'fastify';

import { getEthereumChainConfig } from '../../../chains/ethereum/ethereum.config';
import { httpErrors } from '../../../services/error-handler';
import { logger } from '../../../services/logger';
import { OneInch } from '../oneinch';
import { OneInchOrderStatusRequest, OneInchOrderStatusResponse } from '../schemas';

async function getOrderStatus(network: string, orderHash: string): Promise<Static<typeof OneInchOrderStatusResponse>> {
  logger.info(`[OneInch getOrderStatus] Order ${orderHash} on ${network}`);

  const oneinch = await OneInch.getInstance(network);
  const sdk = oneinch.getSDKForQuote();

  try {
    const data = await sdk.getOrderStatus(orderHash);

    let status = 0; // PENDING
    if (data.status === OrderStatus.Filled) {
      status = 1;
    } else if (data.status === OrderStatus.Expired || data.status === OrderStatus.Cancelled) {
      status = -1;
    }

    return {
      status,
      orderHash,
      fusionStatus: data.status,
    };
  } catch (error: any) {
    logger.error(`[OneInch getOrderStatus] Failed to get order status: ${error.message}`);
    throw httpErrors.internalServerError(error.message || 'Failed to get order status');
  }
}

export { getOrderStatus };

export const orderStatusRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get<{
    Querystring: Static<typeof OneInchOrderStatusRequest>;
    Reply: Static<typeof OneInchOrderStatusResponse>;
  }>(
    '/order-status',
    {
      schema: {
        description: 'Get status of a 1inch Fusion order',
        tags: ['/connector/oneinch'],
        querystring: OneInchOrderStatusRequest,
        response: { 200: OneInchOrderStatusResponse },
      },
    },
    async (request) => {
      try {
        const { network = getEthereumChainConfig().defaultNetwork, orderHash } = request.query;

        return await getOrderStatus(network, orderHash);
      } catch (e: any) {
        if (e.statusCode) throw e;
        logger.error('Error getting 1inch order status:', e);
        throw httpErrors.internalServerError(e.message || 'Internal server error');
      }
    },
  );
};

export default orderStatusRoute;
