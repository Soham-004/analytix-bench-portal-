// ==============================================================================
// Audit Log Service: Read-Only Client Access to Server Append-Only Trail
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';

export interface AuditLogEntry {
  id: string;
  actorId?: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  beforePayload?: any;
  afterPayload?: any;
  occurredAt: string;
}

export const auditLogService = {
  /**
   * Fetches audit logs from PostgreSQL (strictly Administrator RLS-protected)
   */
  async fetchAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    assertSupabaseConfigured('audit log retrieval');
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('occurred_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(error.message);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      beforePayload: row.before_payload,
      afterPayload: row.after_payload,
      occurredAt: row.occurred_at,
    }));
  },
};
