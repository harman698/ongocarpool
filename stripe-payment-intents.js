"use strict";
/**
 * Netlify Function: Stripe Payment Intents
 * Handles payment intent creation, capture, cancellation, and refunds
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
/**
 * Create Payment Intent for Authorization Hold
 */
async function createPaymentIntent(request) {
    try {
        // Input validation
        if (!request.amount || request.amount <= 0) {
            return {
                success: false,
                error: 'Invalid amount specified'
            };
        }
        if (!request.booking_id || !request.user_id) {
            return {
                success: false,
                error: 'Missing required booking or user information'
            };
        }
        // Convert amount to cents for Stripe
        const amountInCents = Math.round(request.amount * 100);
        // Create payment intent with authorization hold
        const paymentIntentParams = {
            amount: amountInCents,
            currency: request.currency.toLowerCase(),
            capture_method: request.capture_method,
            metadata: {
                booking_id: request.booking_id.toString(),
                user_id: request.user_id,
                app: 'OnGoPool',
                created_at: new Date().toISOString()
            },
            automatic_payment_methods: {
                enabled: true,
            },
        };
        // Use saved payment method if provided
        if (request.payment_method_id) {
            paymentIntentParams.payment_method = request.payment_method_id;
            paymentIntentParams.confirm = true; // Auto-confirm with saved payment method
        }
        const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams);
        return {
            success: true,
            payment_intent: paymentIntent,
            client_secret: paymentIntent.client_secret
        };
    }
    catch (error) {
        console.error('Error creating payment intent:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to create payment authorization'
        };
    }
}
/**
 * Capture Payment Intent (Convert Authorization to Charge)
 */
async function capturePaymentIntent(request) {
    try {
        // Input validation
        if (!request.payment_intent_id) {
            return {
                success: false,
                error: 'Payment intent ID is required'
            };
        }
        // Get current payment intent status
        const paymentIntent = await stripe.paymentIntents.retrieve(request.payment_intent_id);
        // Check if payment intent is in capturable state
        if (paymentIntent.status !== 'requires_capture') {
            return {
                success: false,
                error: `Payment intent cannot be captured. Current status: ${paymentIntent.status}`
            };
        }
        // Calculate capture amount
        let captureAmount = paymentIntent.amount;
        if (request.amount_to_capture) {
            captureAmount = Math.round(request.amount_to_capture * 100);
            // Validate capture amount doesn't exceed authorized amount
            if (captureAmount > paymentIntent.amount) {
                return {
                    success: false,
                    error: 'Capture amount cannot exceed authorized amount'
                };
            }
        }
        // Capture the payment
        const capturedPayment = await stripe.paymentIntents.capture(request.payment_intent_id, captureAmount < paymentIntent.amount ? { amount_to_capture: captureAmount } : {});
        return {
            success: true,
            payment_intent: capturedPayment,
            amount_processed: captureAmount / 100 // Convert back to dollars
        };
    }
    catch (error) {
        console.error('Error capturing payment intent:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to capture payment'
        };
    }
}
/**
 * Cancel Payment Intent (Void Authorization)
 */
async function cancelPaymentIntent(request) {
    try {
        // Input validation
        if (!request.payment_intent_id) {
            return {
                success: false,
                error: 'Payment intent ID is required'
            };
        }
        // Get current payment intent status
        const paymentIntent = await stripe.paymentIntents.retrieve(request.payment_intent_id);
        // Check if payment intent can be cancelled
        if (!['requires_payment_method', 'requires_capture', 'requires_confirmation', 'requires_action'].includes(paymentIntent.status)) {
            return {
                success: false,
                error: `Payment intent cannot be cancelled. Current status: ${paymentIntent.status}`
            };
        }
        // Add cancellation reason to metadata if provided
        let updateParams = {};
        if (request.cancellation_reason) {
            updateParams.metadata = {
                ...paymentIntent.metadata,
                cancellation_reason: request.cancellation_reason,
                cancelled_at: new Date().toISOString()
            };
        }
        // Update metadata if provided, then cancel
        if (Object.keys(updateParams).length > 0) {
            await stripe.paymentIntents.update(request.payment_intent_id, updateParams);
        }
        const cancelledPayment = await stripe.paymentIntents.cancel(request.payment_intent_id);
        return {
            success: true,
            payment_intent: cancelledPayment,
            amount_processed: 0 // No money was captured
        };
    }
    catch (error) {
        console.error('Error cancelling payment intent:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to cancel payment authorization'
        };
    }
}
/**
 * Create Refund for Captured Payment
 */
async function createRefund(request) {
    try {
        // Input validation
        if (!request.payment_intent_id) {
            return {
                success: false,
                error: 'Payment intent ID is required'
            };
        }
        // Get payment intent to validate it's refundable
        const paymentIntent = await stripe.paymentIntents.retrieve(request.payment_intent_id);
        if (paymentIntent.status !== 'succeeded') {
            return {
                success: false,
                error: `Payment cannot be refunded. Current status: ${paymentIntent.status}`
            };
        }
        // Calculate refund amount
        let refundAmount = paymentIntent.amount_received;
        if (request.amount) {
            refundAmount = Math.round(request.amount * 100);
            // Validate refund amount doesn't exceed captured amount
            if (refundAmount > paymentIntent.amount_received) {
                return {
                    success: false,
                    error: 'Refund amount cannot exceed captured amount'
                };
            }
        }
        // Create refund parameters
        const refundParams = {
            payment_intent: request.payment_intent_id,
            amount: refundAmount,
            metadata: {
                booking_id: paymentIntent.metadata.booking_id || '',
                user_id: paymentIntent.metadata.user_id || '',
                refund_reason: request.reason || 'requested',
                refunded_at: new Date().toISOString()
            }
        };
        // Create the refund
        const refund = await stripe.refunds.create(refundParams);
        return {
            success: true,
            refund: refund,
            amount_processed: refundAmount / 100 // Convert back to dollars
        };
    }
    catch (error) {
        console.error('Error creating refund:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to process refund'
        };
    }
}
/**
 * Get Payment Intent Status
 */
async function getPaymentIntent(paymentIntentId) {
    try {
        if (!paymentIntentId) {
            return {
                success: false,
                error: 'Payment intent ID is required'
            };
        }
        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        return {
            success: true,
            payment_intent: paymentIntent
        };
    }
    catch (error) {
        console.error('Error retrieving payment intent:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to retrieve payment status'
        };
    }
}
/**
 * Parse path and extract action
 */
function parseAction(path) {
    const segments = path.split('/').filter(Boolean);
    if (segments.includes('capture')) {
        return { action: 'capture' };
    }
    if (segments.includes('cancel')) {
        return { action: 'cancel' };
    }
    if (segments.includes('refunds')) {
        return { action: 'refund' };
    }
    // Check for GET request with ID
    const lastSegment = segments[segments.length - 1];
    if (lastSegment && lastSegment.startsWith('pi_')) {
        return { action: 'get', id: lastSegment };
    }
    return { action: 'create' };
}
/**
 * Main Netlify Function Handler
 */
const handler = async (event, context) => {
    // Enable CORS
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Content-Type': 'application/json',
    };
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers,
            body: '',
        };
    }
    try {
        const { httpMethod, path, body } = event;
        const { action, id } = parseAction(path);
        let result;
        if (httpMethod === 'POST') {
            const requestData = body ? JSON.parse(body) : {};
            switch (action) {
                case 'create':
                    result = await createPaymentIntent(requestData);
                    break;
                case 'capture':
                    result = await capturePaymentIntent(requestData);
                    break;
                case 'cancel':
                    result = await cancelPaymentIntent(requestData);
                    break;
                case 'refund':
                    result = await createRefund(requestData);
                    break;
                default:
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({
                            success: false,
                            error: 'Endpoint not found',
                            timestamp: new Date().toISOString(),
                        }),
                    };
            }
        }
        else if (httpMethod === 'GET' && action === 'get' && id) {
            result = await getPaymentIntent(id);
        }
        else {
            return {
                statusCode: 405,
                headers,
                body: JSON.stringify({
                    success: false,
                    error: 'Method not allowed',
                    timestamp: new Date().toISOString(),
                }),
            };
        }
        const statusCode = result.success ? 200 : 400;
        return {
            statusCode,
            headers,
            body: JSON.stringify({
                success: result.success,
                data: result.success ? {
                    payment_intent: result.payment_intent || result.payment_intent,
                    client_secret: result.client_secret,
                    refund: result.refund,
                    amount_processed: result.amount_processed,
                } : undefined,
                error: result.error,
                timestamp: new Date().toISOString(),
                statusCode,
            }),
        };
    }
    catch (error) {
        console.error('Stripe Payment Intents Function Error:', error);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({
                success: false,
                error: 'Internal server error',
                timestamp: new Date().toISOString(),
            }),
        };
    }
};
exports.handler = handler;
//# sourceMappingURL=stripe-payment-intents.js.map