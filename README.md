# OnGoPool Netlify Serverless Functions

This directory contains the serverless functions for the OnGoPool carpool application, designed to run on Netlify Functions.

## Build Requirements - CRITICAL

**IMPORTANT**: The functions are written in TypeScript and must be compiled before deployment.

### Build Process
```bash
# Install function dependencies
cd netlify/functions
npm install --legacy-peer-deps

# Compile TypeScript functions
npm run build
```

### Deployment Configuration
The main `package.json` includes function compilation in the build process:
```json
{
  "scripts": {
    "build": "npm run build:functions && vite build",
    "build:functions": "cd netlify/functions && npm install --legacy-peer-deps && npm run build"
  }
}
```

Netlify configuration:
```toml
# netlify.toml
[build]
  command = "npm run build"  # Builds both app and functions
  functions = "netlify/functions/dist"  # Points to compiled JS files

[[redirects]]
  from = "/api/stripe/*"
  to = "/.netlify/functions/stripe-:splat"
  status = 200
```

## Functions Overview

### Payment Processing Functions

#### 1. `stripe-payment-intents.ts`
Handles Stripe payment operations including:
- **Create Payment Intent**: Authorization holds for ride requests
- **Capture Payment**: Convert authorization to charge when driver accepts
- **Cancel Payment**: Void authorization when ride is rejected or times out
- **Refund Payment**: Process refunds for completed payments
- **Get Payment Status**: Retrieve payment intent details

**Endpoints:**
- `POST /.netlify/functions/stripe-payment-intents` - Create payment intent
- `POST /.netlify/functions/stripe-payment-intents/capture` - Capture authorized payment
- `POST /.netlify/functions/stripe-payment-intents/cancel` - Cancel authorization
- `POST /.netlify/functions/stripe-payment-intents/refunds` - Create refund
- `GET /.netlify/functions/stripe-payment-intents/{payment_intent_id}` - Get status

#### 2. `paypal-payment-intents.ts` 
Handles PayPal payment operations including:
- **Create PayPal Order**: Authorization or direct capture
- **Capture PayPal Payment**: Complete authorized payments
- **Cancel PayPal Order**: Void authorizations or cancel orders
- **Refund PayPal Payment**: Process PayPal refunds
- **Get PayPal Order**: Retrieve order details

**Endpoints:**
- `POST /.netlify/functions/paypal-payment-intents` - Create PayPal order
- `POST /.netlify/functions/paypal-payment-intents/capture` - Capture payment
- `POST /.netlify/functions/paypal-payment-intents/cancel` - Cancel order/auth
- `POST /.netlify/functions/paypal-payment-intents/refunds` - Create refund
- `GET /.netlify/functions/paypal-payment-intents/{order_id}` - Get order details

#### 3. `stripe-customers.ts`
Manages Stripe customers and payment methods:
- **Customer Management**: Create, update, delete customers
- **Payment Method Storage**: Save and manage payment methods
- **Billing Details**: Update customer billing information

#### 4. `payment-methods.ts`
Unified payment method management for both Stripe and PayPal:
- **Save Payment Methods**: Store user payment preferences
- **List Payment Methods**: Retrieve user's saved methods
- **Update Payment Methods**: Modify saved payment details
- **Delete Payment Methods**: Remove saved payment methods

#### 5. `stripe-webhooks.ts`
Real-time Stripe event processing:
- **Webhook Verification**: Secure signature validation
- **Payment Event Processing**: Handle payment status changes
- **Database Synchronization**: Update booking and payment records
- **Error Handling**: Comprehensive error logging and recovery

### Database Operations

#### 6. `supabase-proxy.ts`
Secure database operations requiring elevated privileges:
- **Admin Database Operations**: Service role access for sensitive operations
- **Row Level Security Bypass**: System operations that require elevated access
- **Secure Authentication**: Proper user validation and authorization
- **Data Validation**: Input sanitization and security checks

## Security Features

### Environment Variables
All functions use environment variables for sensitive configuration:

```bash
# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_* or sk_live_*
STRIPE_WEBHOOK_SECRET=whsec_*

# PayPal Configuration  
PAYPAL_CLIENT_ID=your_paypal_client_id
PAYPAL_CLIENT_SECRET=your_paypal_secret

# Supabase Configuration
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
VITE_SUPABASE_URL=your_supabase_url
```

### Request Validation
- CORS headers for secure cross-origin requests
- HTTP method validation (GET, POST, DELETE)
- Request body validation and sanitization
- Authentication token verification

### Error Handling
- Comprehensive error logging
- User-friendly error responses
- Security-conscious error messages (no sensitive data exposure)
- Proper HTTP status codes

## API Integration

### Frontend Integration
The functions integrate seamlessly with the OnGoPool React app:

```typescript
// Example: Creating a payment intent
const response = await fetch('/.netlify/functions/stripe-payment-intents', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    amount: 32.75,
    currency: 'cad',
    capture_method: 'manual', // For payment holds
    booking_id: bookingId,
    user_id: userId
  })
});
```

### Database Integration
Functions connect to Supabase for:
- Payment record storage
- Booking status updates
- User profile synchronization
- Earnings tracking
- Audit trail maintenance

## Payment Flow Architecture

### Ride Booking Payment Flow
1. **User requests ride** → Frontend calls payment intent creation
2. **Payment hold created** → Funds authorized but not captured
3. **Driver accepts/rejects** → Payment captured or refunded
4. **12-hour timeout** → Automatic refund if no driver response

### Payment Method Management
1. **User adds payment method** → Secure tokenization via Stripe/PayPal
2. **Payment method saved** → Token stored in database
3. **Future bookings** → Reuse saved payment methods
4. **Payment processing** → Secure server-side charge processing

## Development and Testing

### Local Development
```bash
# Install dependencies
cd netlify/functions
npm install --legacy-peer-deps

# Build functions
npm run build

# Test locally with Netlify CLI
netlify dev
```

### Testing Environment
- Stripe test mode with test cards
- PayPal sandbox environment
- Supabase development database
- Mock payment scenarios

## Deployment Process

### Successful Build Requirements
1. **TypeScript Compilation**: All `.ts` files must compile to `.js`
2. **Dependency Installation**: Functions require their own `node_modules`
3. **Build Integration**: Main build process includes function compilation
4. **Function Directory**: Netlify looks for compiled functions in `netlify/functions/dist`

### Common Issues
- **Missing Dependencies**: Run `npm install` in functions directory
- **TypeScript Errors**: Fix all compilation errors before deployment
- **Build Path**: Ensure `netlify.toml` points to `netlify/functions/dist`
- **Environment Variables**: Set all required variables in Netlify dashboard

This serverless architecture provides a secure, scalable foundation for OnGoPool's payment processing needs while maintaining high availability and performance standards.