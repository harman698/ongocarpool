"use strict";
/**
 * Netlify Function: Stripe Customer Management
 * Handles customer creation, payment methods, and subscription management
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
 * Create Stripe Customer
 */
async function createCustomer(request) {
    try {
        // Input validation
        if (!request.email || !request.user_id) {
            return {
                success: false,
                error: 'Email and user ID are required'
            };
        }
        // Check if customer already exists
        const existingCustomers = await stripe.customers.list({
            email: request.email,
            limit: 1
        });
        if (existingCustomers.data.length > 0) {
            const existingCustomer = existingCustomers.data[0];
            // Update existing customer with new metadata if needed
            if (request.user_id && existingCustomer.metadata.user_id !== request.user_id) {
                const updatedCustomer = await stripe.customers.update(existingCustomer.id, {
                    metadata: {
                        ...existingCustomer.metadata,
                        user_id: request.user_id,
                        updated_at: new Date().toISOString()
                    }
                });
                return {
                    success: true,
                    customer: updatedCustomer
                };
            }
            return {
                success: true,
                customer: existingCustomer
            };
        }
        // Create new customer
        const customerParams = {
            email: request.email,
            name: request.name,
            phone: request.phone,
            metadata: {
                user_id: request.user_id,
                app: 'OnGoPool',
                created_at: new Date().toISOString(),
                ...request.metadata
            }
        };
        const customer = await stripe.customers.create(customerParams);
        return {
            success: true,
            customer: customer
        };
    }
    catch (error) {
        console.error('Error creating customer:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to create customer'
        };
    }
}
/**
 * Get Customer by ID or Email
 */
async function getCustomer(customerIdOrEmail) {
    try {
        let customer;
        // Check if the parameter is an email or customer ID
        if (customerIdOrEmail.includes('@')) {
            // Search by email
            const customers = await stripe.customers.list({
                email: customerIdOrEmail,
                limit: 1
            });
            if (customers.data.length === 0) {
                return {
                    success: false,
                    error: 'Customer not found'
                };
            }
            customer = customers.data[0];
        }
        else {
            // Get by customer ID
            customer = await stripe.customers.retrieve(customerIdOrEmail);
        }
        return {
            success: true,
            customer: customer
        };
    }
    catch (error) {
        console.error('Error retrieving customer:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to retrieve customer'
        };
    }
}
/**
 * Update Customer Information
 */
async function updateCustomer(request) {
    try {
        if (!request.customer_id) {
            return {
                success: false,
                error: 'Customer ID is required'
            };
        }
        const updateParams = {};
        if (request.email)
            updateParams.email = request.email;
        if (request.name)
            updateParams.name = request.name;
        if (request.phone)
            updateParams.phone = request.phone;
        if (request.metadata) {
            updateParams.metadata = {
                ...request.metadata,
                updated_at: new Date().toISOString()
            };
        }
        const customer = await stripe.customers.update(request.customer_id, updateParams);
        return {
            success: true,
            customer: customer
        };
    }
    catch (error) {
        console.error('Error updating customer:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to update customer'
        };
    }
}
/**
 * Attach Payment Method to Customer
 */
async function attachPaymentMethod(request) {
    try {
        if (!request.customer_id || !request.payment_method_id) {
            return {
                success: false,
                error: 'Customer ID and payment method ID are required'
            };
        }
        // Attach payment method to customer
        const paymentMethod = await stripe.paymentMethods.attach(request.payment_method_id, {
            customer: request.customer_id
        });
        // Set as default payment method if requested
        if (request.set_as_default) {
            await stripe.customers.update(request.customer_id, {
                invoice_settings: {
                    default_payment_method: request.payment_method_id
                }
            });
        }
        return {
            success: true,
            payment_method: paymentMethod
        };
    }
    catch (error) {
        console.error('Error attaching payment method:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to attach payment method'
        };
    }
}
/**
 * Create Setup Intent for Saving Payment Methods
 */
async function createSetupIntent(customerId, paymentMethodTypes = ['card']) {
    try {
        if (!customerId) {
            return {
                success: false,
                error: 'Customer ID is required'
            };
        }
        const setupIntent = await stripe.setupIntents.create({
            customer: customerId,
            payment_method_types: paymentMethodTypes,
            usage: 'off_session', // For future payments
            metadata: {
                created_at: new Date().toISOString(),
                app: 'OnGoPool'
            }
        });
        return {
            success: true,
            setup_intent: setupIntent,
            client_secret: setupIntent.client_secret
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
 * List Customer Payment Methods
 */
async function listCustomerPaymentMethods(customerId, type = 'card') {
    try {
        if (!customerId) {
            return {
                success: false,
                error: 'Customer ID is required'
            };
        }
        const paymentMethods = await stripe.paymentMethods.list({
            customer: customerId,
            type: type
        });
        return {
            success: true,
            payment_methods: paymentMethods.data
        };
    }
    catch (error) {
        console.error('Error listing payment methods:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to list payment methods'
        };
    }
}
/**
 * Parse action from URL path
 */
function parseCustomerAction(path) {
    const segments = path.split('/').filter(Boolean);
    // Remove 'stripe-customers' prefix
    const actionSegments = segments.slice(1);
    if (actionSegments.length === 0) {
        return { action: 'create' };
    }
    const customerId = actionSegments[0];
    if (actionSegments.length === 1) {
        return { action: 'customer', customerId };
    }
    if (actionSegments[1] === 'payment-methods') {
        return { action: 'payment-methods', customerId };
    }
    if (actionSegments[0] === 'setup-intents') {
        return { action: 'setup-intent' };
    }
    return { action: 'unknown' };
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
        const { action, customerId, subResource } = parseCustomerAction(path);
        let result;
        if (httpMethod === 'POST') {
            const requestData = body ? JSON.parse(body) : {};
            switch (action) {
                case 'create':
                    result = await createCustomer(requestData);
                    break;
                case 'setup-intent':
                    const { customer_id, payment_method_types } = requestData;
                    result = await createSetupIntent(customer_id, payment_method_types);
                    break;
                case 'payment-methods':
                    if (customerId) {
                        result = await attachPaymentMethod({ customer_id: customerId, ...requestData });
                    }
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
            switch (action) {
                case 'customer':
                    if (customerId) {
                        result = await getCustomer(customerId);
                    }
                    break;
                case 'payment-methods':
                    if (customerId) {
                        const type = queryStringParameters?.type || 'card';
                        result = await listCustomerPaymentMethods(customerId, type);
                    }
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
        else if (httpMethod === 'PUT' && action === 'customer' && customerId) {
            const requestData = body ? JSON.parse(body) : {};
            result = await updateCustomer({ customer_id: customerId, ...requestData });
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
        const statusCode = result?.success ? 200 : 400;
        return {
            statusCode,
            headers,
            body: JSON.stringify({
                success: result?.success || false,
                data: result?.success ? {
                    customer: result.customer,
                    payment_method: result.payment_method,
                    payment_methods: result.payment_methods,
                    setup_intent: result.setup_intent,
                    client_secret: result.client_secret,
                } : undefined,
                error: result?.error,
                timestamp: new Date().toISOString(),
                statusCode,
            }),
        };
    }
    catch (error) {
        console.error('Stripe Customer Management Function Error:', error);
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
//# sourceMappingURL=stripe-customers.js.map