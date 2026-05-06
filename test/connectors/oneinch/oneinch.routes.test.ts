import fastify from 'fastify';

import { oneinchRoutes } from '../../../src/connectors/oneinch/oneinch.routes';

describe('OneInch Routes Tests', () => {
  let app: any;

  beforeAll(async () => {
    app = fastify();
    await app.register(oneinchRoutes.router, { prefix: '/connectors/oneinch/router' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('should register quote-swap route', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/connectors/oneinch/router/quote-swap',
      query: {
        baseToken: 'WETH',
        quoteToken: 'USDC',
        amount: '1',
        side: 'SELL',
      },
    });

    expect(response.statusCode).not.toBe(404);
  });
});
