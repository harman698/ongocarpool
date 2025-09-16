"use strict";
/**
 * Netlify Function: Stripe Webhooks
 * Handles Stripe webhook events for payment processing
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const stripe_1 = __importDefault(require("stripe"));
// Initialize Stripe with secret key from environment
const stripe = new stripe_1.default(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2023-10-16',
});
const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
/**
 * Handle Payment Intent Events
 */
async function handlePaymentIntentEvent(event) {
    const paymentIntent = event.data.object;
    console.log(`PaymentIntent ${event.type}:`, paymentIntent.id);
    switch (event.type) {
        case 'payment_intent.succeeded':
            console.log(`Payment succeeded: ${paymentIntent.id}`);
            console.log(`Amount: ${paymentIntent.amount / 100} ${paymentIntent.currency.toUpperCase()}`);
            console.log(`Booking ID: ${paymentIntent.metadata.booking_id}`);
            console.log(`User ID: ${paymentIntent.metadata.user_id}`);
            // Here you would typically update your database
            // with the successful payment information
            break;
        case 'payment_intent.payment_failed':
            console.log(`Payment failed: ${paymentIntent.id}`);
            console.log(`Failure reason: ${paymentIntent.last_payment_error?.message}`);
            // Handle failed payment - update booking status, notify user
            break;
        case 'payment_intent.canceled':
            console.log(`Payment canceled: ${paymentIntent.id}`);
            console.log(`Cancellation reason: ${paymentIntent.metadata.cancellation_reason || 'User requested'}`);
            // Handle canceled payment - release booking, refund if necessary
            break;
        case 'payment_intent.requires_action':
            console.log(`Payment requires action: ${paymentIntent.id}`);
            console.log(`Next action: ${paymentIntent.next_action?.type}`);
            // Handle payment that requires additional action (3D Secure, etc.)
            break;
        case 'payment_intent.amount_capturable_updated':
            console.log(`Payment amount capturable updated: ${paymentIntent.id}`);
            // Handle partial captures or hold amount changes
            break;
    }
}
/**
 * Handle Customer Events
 */
async function handleCustomerEvent(event) {
    const customer = event.data.object;
    console.log(`Customer ${event.type}:`, customer.id);
    switch (event.type) {
        case 'customer.created':
            console.log(`New customer created: ${customer.id}`);
            console.log(`Email: ${customer.email}`);
            console.log(`User ID: ${customer.metadata.user_id}`);
            // Sync customer creation with your database
            break;
        case 'customer.updated':
            console.log(`Customer updated: ${customer.id}`);
            // Sync customer updates with your database
            break;
        case 'customer.deleted':
            console.log(`Customer deleted: ${customer.id}`);
            // Handle customer deletion - clean up references
            break;
    }
}
/**
 * Handle Payment Method Events
 */
async function handlePaymentMethodEvent(event) {
    const paymentMethod = event.data.object;
    console.log(`PaymentMethod ${event.type}:`, paymentMethod.id);
    switch (event.type) {
        case 'payment_method.attached':
            console.log(`Payment method attached: ${paymentMethod.id}`);
            console.log(`Customer: ${paymentMethod.customer}`);
            console.log(`Type: ${paymentMethod.type}`);
            if (paymentMethod.card) {
                console.log(`Card: **** **** **** ${paymentMethod.card.last4} (${paymentMethod.card.brand})`);
            }
            // Update user's saved payment methods in database
            break;
        case 'payment_method.detached':
            console.log(`Payment method detached: ${paymentMethod.id}`);
            // Remove payment method from user's saved methods
            break;
        case 'payment_method.automatically_updated':
            console.log(`Payment method automatically updated: ${paymentMethod.id}`);
            // Handle automatic card updates (e.g., new expiry date)
            break;
    }
}
/**
 * Handle Setup Intent Events
 */
async function handleSetupIntentEvent(event) {
    const setupIntent = event.data.object;
    console.log(`SetupIntent ${event.type}:`, setupIntent.id);
    switch (event.type) {
        case 'setup_intent.succeeded':
            console.log(`Setup intent succeeded: ${setupIntent.id}`);
            console.log(`Customer: ${setupIntent.customer}`);
            console.log(`Payment method: ${setupIntent.payment_method}`);
            // Payment method was successfully set up for future use
            // Update database to reflect saved payment method
            break;
        case 'setup_intent.setup_failed':
            console.log(`Setup intent failed: ${setupIntent.id}`);
            console.log(`Failure reason: ${setupIntent.last_setup_error?.message}`);
            // Handle setup failure - notify user
            break;
        case 'setup_intent.requires_action':
            console.log(`Setup intent requires action: ${setupIntent.id}`);
            // Handle setup that requires additional verification
            break;
    }
}
/**
 * Handle Charge Events
 */
async function handleChargeEvent(event) {
    const charge = event.data.object;
    console.log(`Charge ${event.type}:`, charge.id);
    switch (event.type) {
        case 'charge.succeeded':
            console.log(`Charge succeeded: ${charge.id}`);
            console.log(`Amount: ${charge.amount / 100} ${charge.currency.toUpperCase()}`);
            console.log(`Payment Intent: ${charge.payment_intent}`);
            // Final confirmation of successful payment
            break;
        case 'charge.failed':
            console.log(`Charge failed: ${charge.id}`);
            console.log(`Failure code: ${charge.failure_code}`);
            console.log(`Failure message: ${charge.failure_message}`);
            // Handle charge failure
            break;
        case 'charge.captured':
            console.log(`Charge captured: ${charge.id}`);
            console.log(`Amount captured: ${charge.amount_captured / 100} ${charge.currency.toUpperCase()}`);
            // Payment hold was successfully captured
            break;
        case 'charge.refunded':
            console.log(`Charge refunded: ${charge.id}`);
            console.log(`Amount refunded: ${charge.amount_refunded / 100} ${charge.currency.toUpperCase()}`);
            // Handle refund processing
            break;
    }
}
/**
 * Handle Refund Events
 */
async function handleRefundEvent(event) {
    const refund = event.data.object;
    console.log(`Refund ${event.type}:`, refund.id);
    switch (event.type) {
        case 'charge.refund.updated':
            console.log(`Refund updated: ${refund.id}`);
            console.log(`Status: ${refund.status}`);
            console.log(`Amount: ${refund.amount / 100}`);
            // Update refund status in database
            break;
    }
}
/**
 * Parse raw body from Netlify event
 */
function parseBody(event) {
    if (event.isBase64Encoded) {
        return Buffer.from(event.body || '', 'base64').toString();
    }
    return event.body || '';
}
/**
 * Main Netlify Function Handler
 */
const handler = async (event, context) => {
    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ error: 'Method not allowed' }),
        };
    }
    const sig = event.headers['stripe-signature'];
    const rawBody = parseBody(event);
    if (!sig) {
        return {
            statusCode: 400,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ error: 'Missing stripe-signature header' }),
        };
    }
    if (!endpointSecret) {
        console.error('STRIPE_WEBHOOK_SECRET environment variable is not set');
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ error: 'Webhook secret not configured' }),
        };
    }
    let webhookEvent;
    try {
        // Verify webhook signature
        webhookEvent = stripe.webhooks.constructEvent(rawBody, sig, endpointSecret);
    }
    catch (err) {
        console.error('Webhook signature verification failed:', err);
        return {
            statusCode: 400,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                error: 'Webhook signature verification failed',
                details: err instanceof Error ? err.message : 'Unknown error'
            }),
        };
    }
    try {
        console.log(`Processing webhook event: ${webhookEvent.type} (${webhookEvent.id})`);
        // Handle the event based on type
        switch (webhookEvent.type) {
            // Payment Intent events
            case 'payment_intent.succeeded':
            case 'payment_intent.payment_failed':
            case 'payment_intent.canceled':
            case 'payment_intent.requires_action':
            case 'payment_intent.amount_capturable_updated':
                await handlePaymentIntentEvent(webhookEvent);
                break;
            // Customer events
            case 'customer.created':
            case 'customer.updated':
            case 'customer.deleted':
                await handleCustomerEvent(webhookEvent);
                break;
            // Payment Method events
            case 'payment_method.attached':
            case 'payment_method.detached':
            case 'payment_method.automatically_updated':
                await handlePaymentMethodEvent(webhookEvent);
                break;
            // Setup Intent events
            case 'setup_intent.succeeded':
            case 'setup_intent.setup_failed':
            case 'setup_intent.requires_action':
                await handleSetupIntentEvent(webhookEvent);
                break;
            // Charge events
            case 'charge.succeeded':
            case 'charge.failed':
            case 'charge.captured':
            case 'charge.refunded':
                await handleChargeEvent(webhookEvent);
                break;
            // Refund events
            case 'charge.refund.updated':
                await handleRefundEvent(webhookEvent);
                break;
            default:
                console.log(`Unhandled event type: ${webhookEvent.type}`);
                console.log('Event data:', JSON.stringify(webhookEvent.data, null, 2));
        }
        console.log(`Successfully processed webhook: ${webhookEvent.type} (${webhookEvent.id})`);
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                received: true,
                event_id: webhookEvent.id,
                event_type: webhookEvent.type
            }),
        };
    }
    catch (error) {
        console.error('Error processing webhook:', error);
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                error: 'Webhook processing failed',
                event_id: webhookEvent.id,
                event_type: webhookEvent.type,
                details: error instanceof Error ? error.message : 'Unknown error'
            }),
        };
    }
};
exports.handler = handler;
//# sourceMappingURL=stripe-webhooks.js.map