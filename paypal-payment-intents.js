"use strict";
/**
 * Netlify Function: PayPal Payment Processing
 * Handles PayPal payment authorization, capture, and refunds for OnGoPool
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
// PayPal API Configuration
const PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID;
const PAYPAL_CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET;
const PAYPAL_BASE_URL = process.env.VITE_PAYPAL_SANDBOX_MODE === 'false'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
/**
 * Get PayPal Access Token
 */
async function getPayPalAccessToken() {
    const auth = Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`).toString('base64');
    const response = await fetch(`${PAYPAL_BASE_URL}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
    });
    if (!response.ok) {
        throw new Error(`Failed to get PayPal access token: ${response.statusText}`);
    }
    const data = await response.json();
    return data.access_token;
}
/**
 * Create PayPal Order for Payment Authorization or Direct Capture
 */
async function createPayPalOrder(request) {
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
        const accessToken = await getPayPalAccessToken();
        // Create PayPal order
        const orderData = {
            intent: request.intent,
            purchase_units: [{
                    reference_id: `booking_${request.booking_id}`,
                    amount: {
                        currency_code: request.currency.toUpperCase(),
                        value: request.amount.toFixed(2)
                    },
                    description: `OnGoPool Ride Booking #${request.booking_id}`,
                    custom_id: `user_${request.user_id}`,
                    invoice_id: `ongopool_${request.booking_id}_${Date.now()}`
                }],
            application_context: {
                brand_name: 'OnGoPool',
                landing_page: 'NO_PREFERENCE',
                user_action: request.intent === 'CAPTURE' ? 'PAY_NOW' : 'CONTINUE',
                return_url: `${process.env.URL || 'https://localhost:3000'}/payment/success`,
                cancel_url: `${process.env.URL || 'https://localhost:3000'}/payment/cancel`
            }
        };
        const response = await fetch(`${PAYPAL_BASE_URL}/v2/checkout/orders`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'PayPal-Request-Id': `ongopool-${Date.now()}-${Math.random()}`,
            },
            body: JSON.stringify(orderData),
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`PayPal API Error: ${JSON.stringify(errorData)}`);
        }
        const order = await response.json();
        return {
            success: true,
            order: order
        };
    }
    catch (error) {
        console.error('Error creating PayPal order:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to create PayPal order'
        };
    }
}
/**
 * Capture PayPal Order (Complete Payment)
 */
async function capturePayPalOrder(request) {
    try {
        if (!request.order_id && !request.authorization_id) {
            return {
                success: false,
                error: 'Order ID or Authorization ID is required'
            };
        }
        const accessToken = await getPayPalAccessToken();
        let captureResponse;
        if (request.authorization_id) {
            // Capture an existing authorization
            captureResponse = await fetch(`${PAYPAL_BASE_URL}/v2/payments/authorizations/${request.authorization_id}/capture`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    'PayPal-Request-Id': `capture-${Date.now()}-${Math.random()}`,
                },
                body: JSON.stringify({
                    note_to_payer: 'OnGoPool ride confirmed - payment captured',
                    final_capture: true
                }),
            });
        }
        else {
            // Capture an order directly
            captureResponse = await fetch(`${PAYPAL_BASE_URL}/v2/checkout/orders/${request.order_id}/capture`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    'PayPal-Request-Id': `capture-${Date.now()}-${Math.random()}`,
                },
                body: JSON.stringify({}),
            });
        }
        if (!captureResponse.ok) {
            const errorData = await captureResponse.json();
            throw new Error(`PayPal Capture Error: ${JSON.stringify(errorData)}`);
        }
        const capture = await captureResponse.json();
        // Extract amount processed
        let amountProcessed = 0;
        if (capture.purchase_units && capture.purchase_units[0]?.payments?.captures) {
            const captureAmount = capture.purchase_units[0].payments.captures[0]?.amount?.value;
            amountProcessed = parseFloat(captureAmount || '0');
        }
        else if (capture.amount) {
            amountProcessed = parseFloat(capture.amount.value || '0');
        }
        return {
            success: true,
            capture: capture,
            amount_processed: amountProcessed
        };
    }
    catch (error) {
        console.error('Error capturing PayPal payment:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to capture PayPal payment'
        };
    }
}
/**
 * Cancel PayPal Order or Authorization
 */
async function cancelPayPalOrder(request) {
    try {
        if (!request.order_id && !request.authorization_id) {
            return {
                success: false,
                error: 'Order ID or Authorization ID is required'
            };
        }
        const accessToken = await getPayPalAccessToken();
        let cancelResponse;
        if (request.authorization_id) {
            // Void an authorization
            cancelResponse = await fetch(`${PAYPAL_BASE_URL}/v2/payments/authorizations/${request.authorization_id}/void`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    'PayPal-Request-Id': `void-${Date.now()}-${Math.random()}`,
                },
                body: JSON.stringify({
                    note_to_payer: request.reason || 'OnGoPool ride cancelled - authorization voided'
                }),
            });
        }
        else {
            // Cancel an order (only works for orders that haven't been captured)
            // PayPal doesn't have a direct cancel endpoint for orders, so we'll return the order status
            const orderResponse = await fetch(`${PAYPAL_BASE_URL}/v2/checkout/orders/${request.order_id}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
            });
            if (!orderResponse.ok) {
                throw new Error('Failed to retrieve order for cancellation');
            }
            const orderData = await orderResponse.json();
            // For orders, we'll just return success as they expire automatically
            return {
                success: true,
                order: orderData,
                amount_processed: 0
            };
        }
        if (!cancelResponse.ok) {
            const errorData = await cancelResponse.json();
            throw new Error(`PayPal Cancel Error: ${JSON.stringify(errorData)}`);
        }
        const cancelData = await cancelResponse.json();
        return {
            success: true,
            authorization: cancelData,
            amount_processed: 0
        };
    }
    catch (error) {
        console.error('Error cancelling PayPal order/authorization:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to cancel PayPal payment'
        };
    }
}
/**
 * Create PayPal Refund
 */
async function refundPayPalPayment(request) {
    try {
        if (!request.capture_id) {
            return {
                success: false,
                error: 'Capture ID is required for refund'
            };
        }
        const accessToken = await getPayPalAccessToken();
        // Prepare refund data
        const refundData = {
            note_to_payer: request.note_to_payer || 'OnGoPool ride refund processed'
        };
        // Add amount if partial refund requested
        if (request.amount) {
            refundData.amount = {
                value: request.amount.toFixed(2),
                currency_code: 'CAD' // Default to CAD, could be made configurable
            };
        }
        const response = await fetch(`${PAYPAL_BASE_URL}/v2/payments/captures/${request.capture_id}/refund`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'PayPal-Request-Id': `refund-${Date.now()}-${Math.random()}`,
            },
            body: JSON.stringify(refundData),
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`PayPal Refund Error: ${JSON.stringify(errorData)}`);
        }
        const refund = await response.json();
        // Extract refund amount
        const refundAmount = parseFloat(refund.amount?.value || '0');
        return {
            success: true,
            refund: refund,
            amount_processed: refundAmount
        };
    }
    catch (error) {
        console.error('Error creating PayPal refund:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to process PayPal refund'
        };
    }
}
/**
 * Get PayPal Order Details
 */
async function getPayPalOrder(orderId) {
    try {
        if (!orderId) {
            return {
                success: false,
                error: 'Order ID is required'
            };
        }
        const accessToken = await getPayPalAccessToken();
        const response = await fetch(`${PAYPAL_BASE_URL}/v2/checkout/orders/${orderId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
            },
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`PayPal Get Order Error: ${JSON.stringify(errorData)}`);
        }
        const order = await response.json();
        return {
            success: true,
            order: order
        };
    }
    catch (error) {
        console.error('Error retrieving PayPal order:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to retrieve PayPal order'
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
    // Check for GET request with order ID
    const lastSegment = segments[segments.length - 1];
    if (lastSegment && (lastSegment.length > 10)) { // PayPal order IDs are longer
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
                    result = await createPayPalOrder(requestData);
                    break;
                case 'capture':
                    result = await capturePayPalOrder(requestData);
                    break;
                case 'cancel':
                    result = await cancelPayPalOrder(requestData);
                    break;
                case 'refund':
                    result = await refundPayPalPayment(requestData);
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
            result = await getPayPalOrder(id);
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
                    order: result.order,
                    capture: result.capture,
                    refund: result.refund,
                    authorization: result.authorization,
                    amount_processed: result.amount_processed,
                } : undefined,
                error: result.error,
                timestamp: new Date().toISOString(),
                statusCode,
            }),
        };
    }
    catch (error) {
        console.error('PayPal Payment Function Error:', error);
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
//# sourceMappingURL=paypal-payment-intents.js.map