/* @license Enterprise */

import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
} from '@nestjs/common';
import { type GqlContextType } from '@nestjs/graphql';

import type Stripe from 'stripe';

import { BillingException } from 'src/engine/core-modules/billing/billing.exception';
import { billingGraphqlApiExceptionHandler } from 'src/engine/core-modules/billing/utils/billing-graphql-api-exception-handler.util';
import { getStripeErrorCatchTargets } from 'src/engine/core-modules/billing/utils/stripe-runtime.util';

@Catch(BillingException, ...getStripeErrorCatchTargets())
export class BillingGraphqlApiExceptionFilter implements ExceptionFilter {
  catch(
    exception: BillingException | Stripe.errors.StripeError,
    host: ArgumentsHost,
  ) {
    if (host.getType<GqlContextType>() !== 'graphql') {
      throw exception;
    }

    return billingGraphqlApiExceptionHandler(exception);
  }
}
