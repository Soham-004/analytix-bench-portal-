// ==============================================================================
// Account & Cohort Service (Fail-Closed & Admin-Authorized)
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { supabase, assertSupabaseConfigured } from './supabase';
import { UserProfile, Cohort, UserRole } from '../types';

export interface CreateUserInput {
  displayName: string;
  email: string;
  role: UserRole;
  cohortId?: string;
}

export const accountService = {
  /**
   * Retrieves verified user profile by ID from PostgreSQL (RLS-enforced)
   */
  async getProfile(userId: string): Promise<UserProfile | null> {
    assertSupabaseConfigured('profile lookup');
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Unable to retrieve user profile.');
    }
    return {
      id: data.id,
      displayName: data.display_name,
      email: data.email,
      role: data.role as UserRole,
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  },

  /**
   * Retrieves cohorts accessible to the authenticated user (RLS-enforced)
   */
  async getCohorts(): Promise<Cohort[]> {
    assertSupabaseConfigured('cohorts lookup');
    const { data, error } = await supabase
      .from('cohorts')
      .select('*, cohort_memberships(count)')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }
    return (data || []).map((c: any) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      isActive: c.is_active,
      memberCount: c.cohort_memberships?.[0]?.count ?? 0,
    }));
  },

  /**
   * Assigns an authoritative role to an existing authenticated user (Admin RPC only)
   */
  async assignRole(userId: string, role: UserRole): Promise<void> {
    assertSupabaseConfigured('role assignment');
    const { error } = await supabase.rpc('admin_assign_user_role', {
      p_target_user_id: userId,
      p_new_role: role,
    });
    if (error) throw new Error(error.message);
  },

  /**
   * Enrolls a student into a cohort (Admin RLS enforced)
   */
  async enrollStudentInCohort(cohortId: string, studentId: string): Promise<boolean> {
    assertSupabaseConfigured('cohort enrollment');
    const { error } = await supabase
      .from('cohort_memberships')
      .insert({ cohort_id: cohortId, user_id: studentId });
    if (error) throw new Error(error.message);
    return true;
  },
};
