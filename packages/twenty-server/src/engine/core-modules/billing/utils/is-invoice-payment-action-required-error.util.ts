/* @license Enterprise */

import { isStripeError } from 'src/engine/core-modules/billing/utils/stripe-runtime.util';

const PAYMENT_ACTION_REQUIRED_ERROR_CODES = [
  'invoice_payment_intent_requires_action',
  'authentication_required',
];

export const isInvoicePaymentActionRequiredError = (error: unknown): boolean =>
  isStripeError(error) &&
  PAYMENT_ACTION_REQUIRED_ERROR_CODES.includes(error.code ?? '');
