import { Type, Static } from '@sinclair/typebox';

import {
  QuoteSwapRequest,
  QuoteSwapResponse,
  ExecuteQuoteRequest,
  SwapExecuteResponse,
  ExecuteSwapRequest,
} from '../../schemas/router-schema';

export const OneInchQuoteSwapRequest = Type.Intersect(
  [
    QuoteSwapRequest,
    Type.Object({
      // Additional optional parameters can be added here if needed for 1inch specific features
    }),
  ],
  { $id: 'OneInchQuoteSwapRequest' },
);

export const OneInchQuoteSwapResponse = Type.Intersect(
  [
    QuoteSwapResponse,
    Type.Object({
      // Store 1inch specific quote details needed for execution
      fusionPreset: Type.Optional(
        Type.String({
          description: 'The preset selected for the fusion order (e.g. fast, medium, slow)',
        }),
      ),
      auctionStartAmount: Type.Optional(
        Type.Number({
          description: 'Start amount of the auction',
        }),
      ),
      auctionEndAmount: Type.Optional(
        Type.Number({
          description: 'End amount of the auction',
        }),
      ),
    }),
  ],
  { $id: 'OneInchQuoteSwapResponse' },
);

export const OneInchExecuteQuoteRequest = Type.Intersect(
  [
    ExecuteQuoteRequest,
    Type.Object({
      // Additional parameters for executing 1inch quote if any
    }),
  ],
  { $id: 'OneInchExecuteQuoteRequest' },
);

export const OneInchExecuteSwapRequest = Type.Intersect(
  [
    ExecuteSwapRequest,
    Type.Object({
      // Additional parameters for 1inch execute swap
    }),
  ],
  { $id: 'OneInchExecuteSwapRequest' },
);

export const OneInchSwapExecuteResponse = Type.Intersect(
  [
    SwapExecuteResponse,
    Type.Object({
      orderHash: Type.Optional(
        Type.String({
          description: '1inch Fusion order hash',
        }),
      ),
    }),
  ],
  { $id: 'OneInchSwapExecuteResponse' },
);

export const OneInchOrderStatusRequest = Type.Object(
  {
    orderHash: Type.String({
      description: 'The 1inch Fusion order hash',
    }),
    network: Type.Optional(
      Type.String({
        description: 'The blockchain network to use',
      }),
    ),
  },
  { $id: 'OneInchOrderStatusRequest' },
);

export const OneInchOrderStatusResponse = Type.Object(
  {
    status: Type.Number({
      description: 'Transaction status: 0 = PENDING, 1 = CONFIRMED, -1 = FAILED',
    }),
    orderHash: Type.String(),
    fusionStatus: Type.String({
      description: '1inch specific order status string',
    }),
  },
  { $id: 'OneInchOrderStatusResponse' },
);
