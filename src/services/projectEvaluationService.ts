import { supabase } from './supabaseService';

export interface ProjectEvaluation {
  id: string;
  project_id: string;
  evaluator_id: string;
  evaluation_scores: Record<string, number>;
  evaluation_comments: Record<string, string>;
  total_score: number | null;
  evaluation_notes: string | null;
  recommended_status: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaveProjectEvaluationParams {
  projectId: string;
  evaluationScores: Record<string, number>;
  evaluationComments: Record<string, string>;
  totalScore: number;
  evaluationNotes: string;
  recommendedStatus: string;
  submit: boolean;
}

// L'évaluateur est dérivé de la session côté base (jamais envoyé par le client).
export const ProjectEvaluationService = {
  async listByProject(projectId: string): Promise<ProjectEvaluation[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('project_evaluations')
      .select('*')
      .eq('project_id', projectId)
      .order('submitted_at', { ascending: false, nullsFirst: false });

    if (error) throw error;
    return data || [];
  },

  async listAll(): Promise<ProjectEvaluation[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('project_evaluations')
      .select('*')
      .order('submitted_at', { ascending: false, nullsFirst: false });

    if (error) throw error;
    return data || [];
  },

  async saveEvaluation(params: SaveProjectEvaluationParams): Promise<ProjectEvaluation | null> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .rpc('save_project_evaluation', {
        p_project_id: params.projectId,
        p_evaluation_scores: params.evaluationScores,
        p_evaluation_comments: params.evaluationComments,
        p_total_score: params.totalScore,
        p_evaluation_notes: params.evaluationNotes,
        p_recommended_status: params.recommendedStatus,
        p_submit: params.submit,
      })
      .maybeSingle();

    if (error) throw error;
    return data;
  },
};
