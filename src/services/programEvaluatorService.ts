import { supabase } from './supabaseService';

export interface ProgramEvaluatorAssignment {
  id: string;
  program_id: string;
  evaluator_id: string;
  assigned_by: string;
  created_at: string;
}

export const ProgramEvaluatorService = {
  async listAll(): Promise<ProgramEvaluatorAssignment[]> {
    if (!supabase) throw new Error('Supabase not available');
    const { data, error } = await supabase
      .from('program_evaluators')
      .select('*');
    if (error) throw error;
    return data || [];
  },

  async listForProgram(programId: string): Promise<ProgramEvaluatorAssignment[]> {
    if (!supabase) throw new Error('Supabase not available');
    const { data, error } = await supabase
      .from('program_evaluators')
      .select('*')
      .eq('program_id', programId);
    if (error) throw error;
    return data || [];
  },

  async listForEvaluator(profileId: string): Promise<ProgramEvaluatorAssignment[]> {
    if (!supabase) throw new Error('Supabase not available');
    const { data, error } = await supabase
      .from('program_evaluators')
      .select('*')
      .eq('evaluator_id', profileId);
    if (error) throw error;
    return data || [];
  },

  async assign(programId: string, evaluatorId: string, assignedBy: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not available');
    const { error } = await supabase
      .from('program_evaluators')
      .insert({ program_id: programId, evaluator_id: evaluatorId, assigned_by: assignedBy });
    if (error) throw error;
  },

  async unassign(assignmentId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not available');
    const { error } = await supabase
      .from('program_evaluators')
      .delete()
      .eq('id', assignmentId);
    if (error) throw error;
  },
};
