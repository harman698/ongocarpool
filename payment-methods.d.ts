/**
 * Netlify Function: Payment Methods Management
 * Handles saving, retrieving, and managing user payment methods for both Stripe and PayPal
 */
import type { Handler } from '@netlify/functions';
interface CreatePaymentMethodRequest {
    user_id: string;
    type: 'stripe' | 'paypal';
    stripe_payment_method_id?: string;
    paypal_payer_id?: string;
    card_details?: {
        last4: string;
        brand: string;
        exp_month: number;
        exp_year: number;
    };
    paypal_details?: {
        email: string;
        payer_id: string;
    };
    is_default?: boolean;
}
interface UpdatePaymentMethodRequest {
    payment_method_id: string;
    is_default?: boolean;
    billing_details?: {
        name?: string;
        email?: string;
        address?: {
            line1?: string;
            line2?: string;
            city?: string;
            state?: string;
            postal_code?: string;
            country?: string;
        };
    };
}
interface DeletePaymentMethodRequest {
    payment_method_id: string;
    user_id: string;
}
interface PaymentMethodResponse {
    success: boolean;
    payment_method?: any;
    payment_methods?: any[];
    error?: string;
}
/**
 * Main Netlify Function Handler
 */
declare const handler: Handler;
export { handler };
export type { CreatePaymentMethodRequest, UpdatePaymentMethodRequest, DeletePaymentMethodRequest, PaymentMethodResponse };
//# sourceMappingURL=payment-methods.d.ts.map