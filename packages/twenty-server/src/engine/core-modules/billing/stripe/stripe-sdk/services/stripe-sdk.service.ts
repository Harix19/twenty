/* @license Enterprise */

import { Injectable } from '@nestjs/common';

import type Stripe from 'stripe';

import { loadStripeModule } from 'src/engine/core-modules/billing/utils/stripe-runtime.util';

@Injectable()
export class StripeSDKService {
  getStripe(stripeApiKey: string): Stripe {
    const StripeConstructor = loadStripeModule();

    return new StripeConstructor(stripeApiKey, {});
  }
}
