import sensible from '@fastify/sensible';
import { FastifyPluginAsync } from 'fastify';

import { oneinchRouterRoutes } from './router-routes';

const oneinchRouterRoutesWrapper: FastifyPluginAsync = async (fastify) => {
  await fastify.register(sensible);

  await fastify.register(async (instance) => {
    instance.addHook('onRoute', (routeOptions) => {
      if (routeOptions.schema && routeOptions.schema.tags) {
        routeOptions.schema.tags = ['/connector/oneinch'];
      }
    });

    await instance.register(oneinchRouterRoutes);
  });
};

export const oneinchRoutes = {
  router: oneinchRouterRoutesWrapper,
};

export default oneinchRoutes;
