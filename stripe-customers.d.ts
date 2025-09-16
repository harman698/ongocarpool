/**
 * Netlify Function: Stripe Customer Management
 * Handles customer creation, payment methods, and subscription management
 */
import Stripe from 'stripe';
import type { Handler } from '@netlify/functions';
interface CreateCustomerRequest {
    email: string;
    name?: string;
    phone?: string;
    user_id: string;
    metadata?: Record<string, string>;
}
interface AttachPaymentMethodRequest {
    customer_id: string;
    payment_method_id: string;
    set_as_default?: boolean;
}
interface DetachPaymentMethodRequest {
    payment_method_id: string;
}
interface UpdateCustomerRequest {
    customer_id: string;
    email?: string;
    name?: string;
    phone?: string;
    metadata?: Record<string, string>;
}
interface CustomerResponse {
    success: boolean;
    customer?: Stripe.Customer;
    error?: string;
}
interface PaymentMethodResponse {
    success: boolean;
    payment_method?: Stripe.PaymentMethod;
    payment_methods?: Stripe.PaymentMethod[];
    error?: string;
}
/**
 * Main Netlify Function Handler
 */
declare const handler: Handler;
export { handler };
export type { CreateCustomerRequest, AttachPaymentMethodRequest, DetachPaymentMethodRequest, UpdateCustomerRequest, CustomerResponse, PaymentMethodResponse };
//# sourceMappingURL=stripe-customers.d.ts.map