/**
 * Netlify Function: Supabase Database Proxy
 * Provides secure server-side access to Supabase with service role permissions
 * Used for operations requiring elevated database access
 */
import type { Handler } from '@netlify/functions';
interface DatabaseQueryRequest {
    operation: 'select' | 'insert' | 'update' | 'delete' | 'upsert' | 'call';
    table?: string;
    function_name?: string;
    data?: any;
    filters?: Array<{
        column: string;
        operator: string;
        value: any;
    }>;
    select?: string;
    limit?: number;
    order?: Array<{
        column: string;
        ascending?: boolean;
    }>;
    user_id?: string;
}
interface AdminOperationRequest {
    operation: 'admin_update_user' | 'admin_delete_user' | 'admin_get_analytics';
    user_id?: string;
    data?: any;
    filters?: any;
}
interface DatabaseResponse {
    success: boolean;
    data?: any;
    count?: number;
    error?: string;
}
/**
 * Main Netlify Function Handler
 */
declare const handler: Handler;
export { handler };
export type { DatabaseQueryRequest, AdminOperationRequest, DatabaseResponse };
//# sourceMappingURL=supabase-proxy.d.ts.map