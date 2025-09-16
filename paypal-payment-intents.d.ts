/**
 * Netlify Function: PayPal Payment Processing
 * Handles PayPal payment authorization, capture, and refunds for OnGoPool
 */
import type { Handler } from '@netlify/functions';
interface CreatePayPalOrderRequest {
    amount: number;
    currency: string;
    intent: 'CAPTURE' | 'AUTHORIZE';
    booking_id: number;
    user_id: string;
}
interface CapturePayPalOrderRequest {
    order_id: string;
    authorization_id?: string;
}
interface CancelPayPalOrderRequest {
    order_id: string;
    authorization_id?: string;
    reason?: string;
}
interface RefundPayPalPaymentRequest {
    capture_id: string;
    amount?: number;
    note_to_payer?: string;
}
interface PayPalResponse {
    success: boolean;
    order?: any;
    capture?: any;
    refund?: any;
    authorization?: any;
    amount_processed?: number;
    error?: string;
}
/**
 * Main Netlify Function Handler
 */
declare const handler: Handler;
export { handler };
export type { CreatePayPalOrderRequest, CapturePayPalOrderRequest, CancelPayPalOrderRequest, RefundPayPalPaymentRequest, PayPalResponse };
//# sourceMappingURL=paypal-payment-intents.d.ts.map