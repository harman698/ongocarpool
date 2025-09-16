/**
 * Netlify Function: Stripe Payment Intents
 * Handles payment intent creation, capture, cancellation, and refunds
 */
import Stripe from 'stripe';
import type { Handler } from '@netlify/functions';
interface CreatePaymentIntentRequest {
    amount: number;
    currency: string;
    capture_method: 'automatic' | 'manual';
    booking_id: number;
    user_id: string;
    payment_method_id?: string;
}
interface CapturePaymentIntentRequest {
    payment_intent_id: string;
    amount_to_capture?: number;
}
interface CancelPaymentIntentRequest {
    payment_intent_id: string;
    cancellation_reason?: string;
}
interface RefundPaymentRequest {
    payment_intent_id: string;
    amount?: number;
    reason?: string;
}
interface PaymentIntentResponse {
    success: boolean;
    payment_intent?: Stripe.PaymentIntent;
    client_secret?: string;
    error?: string;
}
interface PaymentActionResponse {
    success: boolean;
    payment_intent?: Stripe.PaymentIntent;
    refund?: Stripe.Refund;
    amount_processed?: number;
    error?: string;
}
/**
 * Main Netlify Function Handler
 */
declare const handler: Handler;
export { handler };
export type { CreatePaymentIntentRequest, CapturePaymentIntentRequest, CancelPaymentIntentRequest, RefundPaymentRequest, PaymentIntentResponse, PaymentActionResponse };
//# sourceMappingURL=stripe-payment-intents.d.ts.map