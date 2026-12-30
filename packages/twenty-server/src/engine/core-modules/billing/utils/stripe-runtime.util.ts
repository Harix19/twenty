import type Stripe from 'stripe';

type StripeModule = typeof Stripe;

let cachedStripeModule: StripeModule | null = null;

export const loadStripeModule = (): StripeModule => {
  if (!cachedStripeModule) {
    const mod = require('stripe') as { default?: StripeModule } | StripeModule;

    cachedStripeModule =
      'default' in mod && mod.default ? mod.default : (mod as StripeModule);
  }

  return cachedStripeModule;
};

export const getStripeErrorCatchTargets = (): Array<
  typeof Stripe.errors.StripeError
> => {
  if (
    process.env.IS_BILLING_ENABLED !== 'true' &&
    process.env.JEST_WORKER_ID === undefined
  ) {
    return [];
  }

  return [loadStripeModule().errors.StripeError];
};

export const isStripeError = (
  error: unknown,
): error is Stripe.errors.StripeError => {
  if (cachedStripeModule) {
    return error instanceof cachedStripeModule.errors.StripeError;
  }

  return (
    error instanceof Error &&
    'type' in error &&
    typeof error.type === 'string' &&
    error.type.startsWith('Stripe')
  );
};

export const isStripeCardError = (
  error: unknown,
): error is Stripe.errors.StripeCardError => {
  if (cachedStripeModule) {
    return error instanceof cachedStripeModule.errors.StripeCardError;
  }

  return (
    error instanceof Error &&
    'type' in error &&
    error.type === 'StripeCardError'
  );
};
