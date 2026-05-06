import { FastifyPluginAsync } from 'fastify';

import executeQuoteRoute from './executeQuote';
import executeSwapRoute from './executeSwap';
import orderStatusRoute from './orderStatus';
import quoteSwapRoute from './quoteSwap';

export const oneinchRouterRoutes: FastifyPluginAsync = async (fastify) => {
  await fastify.register(quoteSwapRoute);
  await fastify.register(executeQuoteRoute);
  await fastify.register(executeSwapRoute);
  await fastify.register(orderStatusRoute);
};

export default oneinchRouterRoutes;
