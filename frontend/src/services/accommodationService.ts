// ==============================================================================
// Accommodation Service: Individualized Student Adjustments (Admin RLS Enforced)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';

export interface GrantAccommodationInput {
  studentId: string;
  assignmentId: string;
  timeMultiplier: number;
  cameraExempt: boolean;
  reason: string;
}

export const accommodationService = {
  /**
   * Grants an administrative accommodation in PostgreSQL (Admin RLS enforced)
   */
  async grantAccommodation(input: GrantAccommodationInput): Promise<boolean> {
    assertSupabaseConfigured('accommodation provisioning');

    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
      throw new Error('Authentication required.');
    }

    const { error } = await supabase.from('accommodations').upsert({
      student_id: input.studentId,
      assignment_id: input.assignmentId,
      time_multiplier: input.timeMultiplier,
      camera_exempt: input.cameraExempt,
      reason: input.reason.trim(),
      granted_by: authData.user.id,
      granted_at: new Date().toISOString(),
    });

    if (error) throw new Error(error.message);
    return true;
  },
};
