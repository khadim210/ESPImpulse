import { supabase } from './supabaseService';

export interface ProjectEvaluatorAssignment {
  id: string;
  project_id: string;
  evaluator_id: string;
  assigned_by: string;
  created_at: string;
}

export const ProjectEvaluatorAssignmentService = {
  async listAll(): Promise<ProjectEvaluatorAssignment[]> {
    if (!supabase) throw new Error('Supabase not available');
    const { data, error } = await supabase
      .from('project_evaluator_assignments')
      .select('*');
    if (error) throw error;
    return data || [];
  },

  async listForProject(projectId: string): Promise<ProjectEvaluatorAssignment[]> {
    if (!supabase) throw new Error('Supabase not available');
    const { data, error } = await supabase
      .from('project_evaluator_assignments')
      .select('*')
      .eq('project_id', projectId);
    if (error) throw error;
    return data || [];
  },

  async assign(projectId: string, evaluatorId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not available');
    const { error } = await supabase.rpc('assign_project_evaluator', {
      p_project_id: projectId,
      p_evaluator_id: evaluatorId,
    });
    if (error) throw error;
  },

  async unassign(assignmentId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not available');
    const { error } = await supabase.rpc('unassign_project_evaluator', {
      p_assignment_id: assignmentId,
    });
    if (error) throw error;
  },
};
