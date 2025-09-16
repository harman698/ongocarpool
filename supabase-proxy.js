"use strict";
/**
 * Netlify Function: Supabase Database Proxy
 * Provides secure server-side access to Supabase with service role permissions
 * Used for operations requiring elevated database access
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
const supabase_js_1 = require("@supabase/supabase-js");
// Initialize Supabase with service role key for elevated permissions
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAdmin = (0, supabase_js_1.createClient)(supabaseUrl, supabaseServiceKey);
/**
 * Execute Database Query with Service Role Permissions
 */
async function executeQuery(request) {
    try {
        // Input validation
        if (!request.operation) {
            return {
                success: false,
                error: 'Operation type is required'
            };
        }
        let query;
        switch (request.operation) {
            case 'select':
                if (!request.table) {
                    return { success: false, error: 'Table name is required for select operation' };
                }
                query = supabaseAdmin
                    .from(request.table)
                    .select(request.select || '*');
                // Apply filters
                if (request.filters) {
                    request.filters.forEach(filter => {
                        query = query.filter(filter.column, filter.operator, filter.value);
                    });
                }
                // Apply ordering
                if (request.order) {
                    request.order.forEach(orderBy => {
                        query = query.order(orderBy.column, { ascending: orderBy.ascending !== false });
                    });
                }
                // Apply limit
                if (request.limit) {
                    query = query.limit(request.limit);
                }
                break;
            case 'insert':
                if (!request.table || !request.data) {
                    return { success: false, error: 'Table name and data are required for insert operation' };
                }
                query = supabaseAdmin
                    .from(request.table)
                    .insert(request.data)
                    .select();
                break;
            case 'update':
                if (!request.table || !request.data) {
                    return { success: false, error: 'Table name and data are required for update operation' };
                }
                query = supabaseAdmin
                    .from(request.table)
                    .update(request.data);
                // Apply filters for update
                if (request.filters) {
                    request.filters.forEach(filter => {
                        query = query.filter(filter.column, filter.operator, filter.value);
                    });
                }
                query = query.select();
                break;
            case 'delete':
                if (!request.table) {
                    return { success: false, error: 'Table name is required for delete operation' };
                }
                query = supabaseAdmin.from(request.table).delete();
                // Apply filters for delete
                if (request.filters) {
                    request.filters.forEach(filter => {
                        query = query.filter(filter.column, filter.operator, filter.value);
                    });
                }
                query = query.select();
                break;
            case 'upsert':
                if (!request.table || !request.data) {
                    return { success: false, error: 'Table name and data are required for upsert operation' };
                }
                query = supabaseAdmin
                    .from(request.table)
                    .upsert(request.data)
                    .select();
                break;
            case 'call':
                if (!request.function_name) {
                    return { success: false, error: 'Function name is required for RPC call' };
                }
                query = supabaseAdmin.rpc(request.function_name, request.data || {});
                break;
            default:
                return {
                    success: false,
                    error: `Unsupported operation: ${request.operation}`
                };
        }
        // Execute the query
        const { data, error, count } = await query;
        if (error) {
            console.error('Supabase query error:', error);
            return {
                success: false,
                error: error.message
            };
        }
        return {
            success: true,
            data,
            count
        };
    }
    catch (error) {
        console.error('Database query execution error:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Database query failed'
        };
    }
}
/**
 * Execute Admin Operations
 */
async function executeAdminOperation(request) {
    try {
        let result;
        switch (request.operation) {
            case 'admin_update_user':
                if (!request.user_id || !request.data) {
                    return { success: false, error: 'User ID and data are required for admin user update' };
                }
                // Update user with admin privileges
                const { data: userData, error: userError } = await supabaseAdmin
                    .from('users')
                    .update(request.data)
                    .eq('id', request.user_id)
                    .select();
                if (userError) {
                    return { success: false, error: userError.message };
                }
                result = userData;
                break;
            case 'admin_delete_user':
                if (!request.user_id) {
                    return { success: false, error: 'User ID is required for admin user deletion' };
                }
                // Soft delete user (update status instead of physical deletion)
                const { data: deletedUser, error: deleteError } = await supabaseAdmin
                    .from('users')
                    .update({
                    status: 'deleted',
                    deleted_at: new Date().toISOString(),
                    email: `deleted_${request.user_id}@deleted.com` // Anonymize email
                })
                    .eq('id', request.user_id)
                    .select();
                if (deleteError) {
                    return { success: false, error: deleteError.message };
                }
                result = deletedUser;
                break;
            case 'admin_get_analytics':
                // Get comprehensive analytics data
                const analyticsQueries = await Promise.all([
                    // Total users
                    supabaseAdmin.from('users').select('id', { count: 'exact', head: true }),
                    // Total rides
                    supabaseAdmin.from('rides').select('id', { count: 'exact', head: true }),
                    // Total earnings
                    supabaseAdmin.from('earnings').select('amount.sum()'),
                    // Active rides (not completed/cancelled)
                    supabaseAdmin.from('rides').select('id', { count: 'exact', head: true }).not('status', 'in', '(completed,cancelled)'),
                ]);
                const [usersCount, ridesCount, totalEarnings, activeRidesCount] = analyticsQueries;
                result = {
                    total_users: usersCount.count || 0,
                    total_rides: ridesCount.count || 0,
                    total_earnings: totalEarnings.data?.[0]?.sum || 0,
                    active_rides: activeRidesCount.count || 0,
                    generated_at: new Date().toISOString()
                };
                break;
            default:
                return {
                    success: false,
                    error: `Unsupported admin operation: ${request.operation}`
                };
        }
        return {
            success: true,
            data: result
        };
    }
    catch (error) {
        console.error('Admin operation execution error:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Admin operation failed'
        };
    }
}
/**
 * Validate Request Authorization
 */
function validateAuthorization(event) {
    // In a real implementation, you would validate the authorization header
    // Check for API key, JWT token, or other authentication mechanism
    const authHeader = event.headers.authorization;
    if (!authHeader) {
        return { valid: false, error: 'Authorization header is required' };
    }
    // For this example, we'll accept any authorization header
    // In production, implement proper authentication validation
    return { valid: true };
}
/**
 * Parse path and extract operation type
 */
function parseOperation(path) {
    const segments = path.split('/').filter(Boolean);
    if (segments.includes('admin')) {
        return { type: 'admin' };
    }
    if (segments.includes('health')) {
        return { type: 'health' };
    }
    return { type: 'query' };
}
/**
 * Health Check Endpoint
 */
async function healthCheck() {
    try {
        // Test database connectivity
        const { data, error } = await supabaseAdmin
            .from('users')
            .select('id')
            .limit(1);
        if (error) {
            return {
                success: false,
                error: `Database connection failed: ${error.message}`
            };
        }
        return {
            success: true,
            data: {
                status: 'healthy',
                database: 'connected',
                timestamp: new Date().toISOString()
            }
        };
    }
    catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Health check failed'
        };
    }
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
        const { type } = parseOperation(path);
        // Health check endpoint doesn't require authorization
        if (type === 'health') {
            const result = await healthCheck();
            return {
                statusCode: result.success ? 200 : 500,
                headers,
                body: JSON.stringify({
                    success: result.success,
                    data: result.data,
                    error: result.error,
                    timestamp: new Date().toISOString(),
                }),
            };
        }
        // Validate authorization for other endpoints
        const authCheck = validateAuthorization(event);
        if (!authCheck.valid) {
            return {
                statusCode: 401,
                headers,
                body: JSON.stringify({
                    success: false,
                    error: authCheck.error,
                    timestamp: new Date().toISOString(),
                }),
            };
        }
        if (httpMethod !== 'POST') {
            return {
                statusCode: 405,
                headers,
                body: JSON.stringify({
                    success: false,
                    error: 'Only POST method is allowed',
                    timestamp: new Date().toISOString(),
                }),
            };
        }
        const requestData = body ? JSON.parse(body) : {};
        let result;
        if (type === 'admin') {
            result = await executeAdminOperation(requestData);
        }
        else {
            result = await executeQuery(requestData);
        }
        const statusCode = result.success ? 200 : 400;
        return {
            statusCode,
            headers,
            body: JSON.stringify({
                success: result.success,
                data: result.data,
                count: result.count,
                error: result.error,
                timestamp: new Date().toISOString(),
                statusCode,
            }),
        };
    }
    catch (error) {
        console.error('Supabase Proxy Function Error:', error);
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
//# sourceMappingURL=supabase-proxy.js.map