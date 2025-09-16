"use strict";
/**
 * Netlify Function: Payment Methods Management
 * Handles saving, retrieving, and managing user payment methods for both Stripe and PayPal
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const stripe_1 = __importDefault(require("stripe"));
// Initialize Stripe
const stripe = new stripe_1.default(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2023-10-16',
});
/**
 * Create Setup Intent for Saving Payment Methods
 */
async function createSetupIntent(userId) {
    try {
        if (!userId) {
            return {
                success: false,
                error: 'User ID is required'
            };
        }
        // Create or retrieve Stripe customer
        let customer;
        try {
            const customers = await stripe.customers.list({
                email: userId, // Using user ID as identifier
                limit: 1,
            });
            if (customers.data.length > 0) {
                customer = customers.data[0];
            }
            else {
                customer = await stripe.customers.create({
                    metadata: {
                        user_id: userId,
                        app: 'OnGoPool'
                    }
                });
            }
        }
        catch (error) {
            console.error('Error creating/retrieving customer:', error);
            return {
                success: false,
                error: 'Failed to create customer'
            };
        }
        // Create setup intent for future payments
        const setupIntent = await stripe.setupIntents.create({
            customer: customer.id,
            usage: 'off_session',
            payment_method_types: ['card'],
            metadata: {
                user_id: userId,
                purpose: 'save_payment_method'
            }
        });
        return {
            success: true,
            payment_method: {
                setup_intent: setupIntent,
                client_secret: setupIntent.client_secret,
                customer_id: customer.id
            }
        };
    }
    catch (error) {
        console.error('Error creating setup intent:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to create setup intent'
        };
    }
}
/**
 * Save Payment Method to Database
 */
async function savePaymentMethod(request) {
    try {
        // Input validation
        if (!request.user_id || !request.type) {
            return {
                success: false,
                error: 'User ID and payment method type are required'
            };
        }
        if (request.type === 'stripe' && !request.stripe_payment_method_id) {
            return {
                success: false,
                error: 'Stripe payment method ID is required for Stripe payment methods'
            };
        }
        if (request.type === 'paypal' && !request.paypal_payer_id) {
            return {
                success: false,
                error: 'PayPal payer ID is required for PayPal payment methods'
            };
        }
        // For Stripe payment methods, get additional details
        let paymentMethodDetails = {};
        if (request.type === 'stripe' && request.stripe_payment_method_id) {
            try {
                const stripePaymentMethod = await stripe.paymentMethods.retrieve(request.stripe_payment_method_id);
                if (stripePaymentMethod.card) {
                    paymentMethodDetails = {
                        last4: stripePaymentMethod.card.last4,
                        brand: stripePaymentMethod.card.brand,
                        exp_month: stripePaymentMethod.card.exp_month,
                        exp_year: stripePaymentMethod.card.exp_year,
                        funding: stripePaymentMethod.card.funding,
                        country: stripePaymentMethod.card.country
                    };
                }
            }
            catch (error) {
                console.error('Error retrieving Stripe payment method details:', error);
                // Continue without detailed card info
            }
        }
        // Create payment method object for database storage
        const paymentMethodData = {
            user_id: request.user_id,
            type: request.type,
            stripe_payment_method_id: request.stripe_payment_method_id || null,
            paypal_payer_id: request.paypal_payer_id || null,
            card_details: request.type === 'stripe' ? {
                ...paymentMethodDetails,
                ...request.card_details
            } : null,
            paypal_details: request.type === 'paypal' ? request.paypal_details : null,
            is_default: request.is_default || false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        // Note: In a real implementation, you would save this to your database
        // For this example, we're returning the structured data
        return {
            success: true,
            payment_method: paymentMethodData
        };
    }
    catch (error) {
        console.error('Error saving payment method:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to save payment method'
        };
    }
}
/**
 * List User Payment Methods
 */
async function listPaymentMethods(userId) {
    try {
        if (!userId) {
            return {
                success: false,
                error: 'User ID is required'
            };
        }
        // Note: In a real implementation, you would query your database
        // For this example, we're returning mock data structure
        const mockPaymentMethods = [
            {
                id: 'pm_1234567890',
                user_id: userId,
                type: 'stripe',
                stripe_payment_method_id: 'pm_1234567890',
                card_details: {
                    last4: '4242',
                    brand: 'visa',
                    exp_month: 12,
                    exp_year: 2025
                },
                is_default: true,
                created_at: '2024-01-01T00:00:00Z'
            }
        ];
        return {
            success: true,
            payment_methods: mockPaymentMethods
        };
    }
    catch (error) {
        console.error('Error listing payment methods:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to retrieve payment methods'
        };
    }
}
/**
 * Update Payment Method
 */
async function updatePaymentMethod(request) {
    try {
        if (!request.payment_method_id) {
            return {
                success: false,
                error: 'Payment method ID is required'
            };
        }
        // For Stripe payment methods, update billing details if provided
        if (request.billing_details && request.payment_method_id.startsWith('pm_')) {
            try {
                const updatedPaymentMethod = await stripe.paymentMethods.update(request.payment_method_id, {
                    billing_details: request.billing_details
                });
                return {
                    success: true,
                    payment_method: updatedPaymentMethod
                };
            }
            catch (error) {
                console.error('Error updating Stripe payment method:', error);
                return {
                    success: false,
                    error: 'Failed to update payment method with Stripe'
                };
            }
        }
        // Note: In a real implementation, you would update your database
        // For PayPal payment methods or default status changes
        return {
            success: true,
            payment_method: {
                id: request.payment_method_id,
                is_default: request.is_default,
                updated_at: new Date().toISOString()
            }
        };
    }
    catch (error) {
        console.error('Error updating payment method:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to update payment method'
        };
    }
}
/**
 * Delete Payment Method
 */
async function deletePaymentMethod(request) {
    try {
        if (!request.payment_method_id || !request.user_id) {
            return {
                success: false,
                error: 'Payment method ID and user ID are required'
            };
        }
        // For Stripe payment methods, detach from customer
        if (request.payment_method_id.startsWith('pm_')) {
            try {
                await stripe.paymentMethods.detach(request.payment_method_id);
            }
            catch (error) {
                console.error('Error detaching Stripe payment method:', error);
                // Continue with database deletion even if Stripe detach fails
            }
        }
        // Note: In a real implementation, you would delete from your database
        return {
            success: true,
            payment_method: {
                id: request.payment_method_id,
                deleted: true,
                deleted_at: new Date().toISOString()
            }
        };
    }
    catch (error) {
        console.error('Error deleting payment method:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to delete payment method'
        };
    }
}
/**
 * Parse path and extract action
 */
function parseAction(path) {
    const segments = path.split('/').filter(Boolean);
    if (segments.includes('setup-intent')) {
        return { action: 'setup-intent' };
    }
    // Check for specific payment method ID operations
    const lastSegment = segments[segments.length - 1];
    const secondLastSegment = segments[segments.length - 2];
    if (secondLastSegment === 'payment-methods' && lastSegment) {
        return { action: 'get', id: lastSegment };
    }
    if (segments.includes('list')) {
        return { action: 'list' };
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
        const { httpMethod, path, body, queryStringParameters } = event;
        const { action, id } = parseAction(path);
        let result;
        if (httpMethod === 'POST') {
            const requestData = body ? JSON.parse(body) : {};
            switch (action) {
                case 'create':
                    result = await savePaymentMethod(requestData);
                    break;
                case 'setup-intent':
                    result = await createSetupIntent(requestData.user_id);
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
        else if (httpMethod === 'GET') {
            const userId = queryStringParameters?.user_id;
            if (action === 'list') {
                result = await listPaymentMethods(userId);
            }
            else {
                return {
                    statusCode: 404,
                    headers,
                    body: JSON.stringify({
                        success: false,
                        error: 'GET endpoint not found',
                        timestamp: new Date().toISOString(),
                    }),
                };
            }
        }
        else if (httpMethod === 'PUT') {
            const requestData = body ? JSON.parse(body) : {};
            result = await updatePaymentMethod(requestData);
        }
        else if (httpMethod === 'DELETE') {
            const requestData = body ? JSON.parse(body) : {};
            result = await deletePaymentMethod(requestData);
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
                    payment_method: result.payment_method,
                    payment_methods: result.payment_methods,
                } : undefined,
                error: result.error,
                timestamp: new Date().toISOString(),
                statusCode,
            }),
        };
    }
    catch (error) {
        console.error('Payment Methods Function Error:', error);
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
//# sourceMappingURL=payment-methods.js.map