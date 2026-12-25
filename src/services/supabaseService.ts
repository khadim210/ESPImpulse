import { createClient } from '@supabase/supabase-js';
import logger from '../utils/logger';

export function getSupabaseEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = localStorage.getItem('parameters-storage');
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.state?.parameters?.enableSupabase === true;
    }
  } catch (error) {
    logger.db.error('Error reading Supabase enabled state:', error);
  }
  return false;
}

function getSupabaseConfig() {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('parameters-storage');
    if (stored) {
      const parsed = JSON.parse(stored);
      const params = parsed.state?.parameters;
      if (params) {
        return {
          url: params.supabaseUrl,
          anonKey: params.supabaseAnonKey
        };
      }
    }
  } catch (error) {
    logger.db.error('Error reading Supabase config:', error);
  }
  return null;
}

// Configuration Supabase
function getSupabaseCredentials() {
  // First try to get from parameters store (if Supabase is enabled)
  if (getSupabaseEnabled()) {
    const config = getSupabaseConfig();
    if (config && config.url && config.anonKey) {
      return {
        url: config.url,
        anonKey: config.anonKey
      };
    }
  }
  
  // Fallback to environment variables
  const envUrl = import.meta.env.VITE_SUPABASE_URL;
  const envAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  
  // Return null if required credentials are missing
  if (!envUrl || !envAnonKey) {
    return null;
  }
  
  return {
    url: envUrl,
    anonKey: envAnonKey,
  };
}

const credentials = getSupabaseCredentials();
const supabaseUrl = credentials?.url;
const supabaseAnonKey = credentials?.anonKey;

if (!supabaseUrl || !supabaseAnonKey) {
  logger.db.error('Missing Supabase configuration. Please check your .env file.');
}

export const supabase = (supabaseUrl && supabaseAnonKey) ? createClient(supabaseUrl, supabaseAnonKey) : null;

// Types pour les données Supabase
export interface SupabaseUser {
  id?: string;
  name: string;
  email: string;
  role: 'admin' | 'partner' | 'manager' | 'submitter' | 'evaluator';
  organization?: string;
  is_active: boolean;
  created_at: string;
  last_login?: string;
  auth_user_id: string;
  partner_id?: string;
}

export interface SupabasePartner {
  id: string;
  name: string;
  description?: string;
  contact_email: string;
  contact_phone?: string;
  address?: string;
  is_active: boolean;
  created_at: string;
  assigned_manager_id?: string;
}

export interface SupabaseProgram {
  id: string;
  name: string;
  description?: string;
  partner_id: string;
  form_template_id?: string;
  budget: number;
  currency: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_locked?: boolean;
  locked_at?: string;
  locked_by?: string;
  created_at: string;
  manager_id?: string;
  selection_criteria: any[];
  eligibility_criteria?: string;
  field_eligibility_criteria?: any[];
  evaluation_criteria: any[];
  custom_ai_prompt?: string;
  min_evaluations?: number;
}

export interface SupabaseProject {
  id: string;
  title: string;
  description: string;
  status: string;
  budget: number;
  timeline: string;
  submitter_id: string;
  program_id: string;
  created_at: string;
  updated_at: string;
  submission_date?: string;
  evaluation_scores?: any;
  evaluation_comments?: any;
  total_evaluation_score?: number;
  evaluation_notes?: string;
  evaluated_by?: string;
  evaluation_date?: string;
  evaluation_count?: number;
  average_evaluation_scores?: any;
  average_evaluation_score?: number;
  formalization_completed: boolean;
  nda_signed: boolean;
  tags: string[];
  form_data?: any;
  recommended_status?: string;
  manually_submitted: boolean;
  eligibility_notes?: string;
  eligibility_checked_by?: string;
  eligibility_checked_at?: string;
  submitted_at?: string;
  project_description?: string;
  project_age_months?: number;
  activity_sector_id?: string;
  submitter_phone?: string;
  submitter_name?: string;
  submitter_email?: string;
}

export interface SupabaseFormTemplate {
  id: string;
  name: string;
  description?: string;
  fields: any[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export class UserService {
  static async getUsers(): Promise<SupabaseUser[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  static async createUser(user: Omit<SupabaseUser, 'id' | 'created_at'>): Promise<SupabaseUser> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    // Use regular client with RLS - admins can insert via RLS policy
    const { data, error } = await supabase
      .from('profiles')
      .insert([user])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async updateUser(id: string, updates: Partial<SupabaseUser>): Promise<SupabaseUser> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    // Écriture via fonction sécurisée : l'auto-modification en direct est limitée
    // à (name, organization) par les privilèges de colonnes.
    const payload: Record<string, unknown> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.organization !== undefined) payload.organization = updates.organization;
    if (updates.email !== undefined) payload.email = updates.email;
    if (updates.role !== undefined) payload.role = updates.role;
    if (updates.is_active !== undefined) payload.is_active = updates.is_active;
    if (updates.partner_id !== undefined) payload.partner_id = updates.partner_id;

    const { data, error } = await supabase
      .rpc('admin_update_profile', { p_profile_id: id, p_updates: payload })
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('Update failed - no data returned');

    return data as SupabaseUser;
  }

  static async deleteUser(id: string): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    // Suppression via fonction sécurisée (vérification admin + détachement des
    // références + suppression du compte d'authentification côté base).
    const { data, error } = await supabase.rpc('admin_delete_user', { p_profile_id: id });

    if (error) throw error;
    if (data === false) throw new Error('Utilisateur non trouvé');
  }
}

export class PartnerService {
  static async getPartners(): Promise<SupabasePartner[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('partners')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  static async createPartner(partner: Omit<SupabasePartner, 'id' | 'created_at'>): Promise<SupabasePartner> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('partners')
      .insert([partner])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async updatePartner(id: string, updates: Partial<SupabasePartner>): Promise<SupabasePartner> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('partners')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async deletePartner(id: string): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { error } = await supabase
      .from('partners')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }
}

export class ProgramService {
  static async getPrograms(): Promise<SupabaseProgram[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }
    
    const { data, error } = await supabase
      .from('programs')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  }

  static async createProgram(program: Omit<SupabaseProgram, 'id' | 'created_at'>): Promise<SupabaseProgram> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('programs')
      .insert([program])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async updateProgram(id: string, updates: Partial<SupabaseProgram>): Promise<SupabaseProgram> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('programs')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async deleteProgram(id: string): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { error } = await supabase
      .from('programs')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }
}

export class ProjectService {
  static async getProjects(): Promise<SupabaseProject[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }
    
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('updated_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  }

  static async createProject(project: Omit<SupabaseProject, 'id' | 'created_at' | 'updated_at'>): Promise<SupabaseProject> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }
    
    const { data, error } = await supabase
      .from('projects')
      .insert([project])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  }

  static async updateProject(id: string, updates: Partial<SupabaseProject>): Promise<SupabaseProject> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }
    
    const { data, error } = await supabase
      .from('projects')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  }

  static async deleteProject(id: string): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }
    
    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
  }
}

export class FormTemplateService {
  static async getFormTemplates(): Promise<SupabaseFormTemplate[]> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('form_templates')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  static async createFormTemplate(template: Omit<SupabaseFormTemplate, 'id' | 'created_at' | 'updated_at'>): Promise<SupabaseFormTemplate> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('form_templates')
      .insert([template])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async updateFormTemplate(id: string, updates: Partial<SupabaseFormTemplate>): Promise<SupabaseFormTemplate> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase
      .from('form_templates')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async deleteFormTemplate(id: string): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { error } = await supabase
      .from('form_templates')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }
}

export class AuthService {
  static async signIn(email: string, password: string): Promise<{ user: any; session: any }> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }
    
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    
    if (error) throw error;
    return data;
  }

  static async signUp(email: string, password: string, userData: { name: string; role?: string; organization?: string }): Promise<{ user: any; session: any }> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: userData.name,
          role: userData.role || 'submitter',
          organization: userData.organization
        },
        emailRedirectTo: `${window.location.origin}/login`
      }
    });

    if (error) throw error;
    return data;
  }

  static async signOut(): Promise<void> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }
    
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

  static async getCurrentUser(): Promise<any> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }
    
    const { data: { user } } = await supabase.auth.getUser();
    return user;
  }

  static async getCurrentUserProfile(): Promise<SupabaseUser | null> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (data) return data;

    const metadata = user.user_metadata || {};
    const newProfile = {
      name: metadata.name || user.email?.split('@')[0] || 'Utilisateur',
      email: user.email || '',
      role: (metadata.role as 'admin' | 'partner' | 'manager' | 'submitter') || 'submitter',
      organization: metadata.organization || '',
      is_active: true,
      auth_user_id: user.id
    };

    const { data: createdProfile, error } = await supabase
      .from('profiles')
      .insert([newProfile])
      .select()
      .single();

    if (error) {
      logger.auth.error('Error creating user profile:', error);
      return null;
    }

    return createdProfile;
  }

  static async updatePassword(newPassword: string): Promise<void> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });

    if (error) throw error;
  }

  static async updateProfile(updates: { name?: string; organization?: string }): Promise<void> {
    if (supabase === null) {
      throw new Error('Supabase not available');
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('No user found');

    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('auth_user_id', user.id);

    if (error) throw error;
  }

  static async updateUserPassword(authUserId: string, newPassword: string): Promise<void> {
    throw new Error('Password updates must be performed through secure admin endpoints.');
  }
}

export class MigrationService {
  static async seedData(): Promise<void> {
    logger.db.info('Starting data seeding...');

    try {
      if (!supabase) {
        logger.db.warn('Supabase not properly configured, skipping data seeding');
        return;
      }

      try {
        const { error: testError } = await supabase
          .from('profiles')
          .select('count')
          .limit(1);

        if (testError) {
          logger.db.warn('Supabase connectivity test failed:', testError.message);
          return;
        }
      } catch (fetchError) {
        logger.db.warn('Network error connecting to Supabase:', fetchError);
        return;
      }

      await this.createDefaultPartners();
      await this.createDefaultPrograms();

      logger.db.info('Data seeding completed successfully');
    } catch (error) {
      logger.db.error('Error during data seeding:', error);
    }
  }

  private static async createDefaultPartners(): Promise<void> {
    if (supabase === null) {
      logger.db.warn('Supabase not available, skipping partners creation');
      return;
    }

    try {
      const defaultPartners = [
        {
          name: 'ESP Impulse Innovation Fund',
          description: 'Fonds d\'investissement sp\u00e9cialis\u00e9 dans l\'innovation technologique et l\'impact social',
          contact_email: 'esp@esp.sn',
          contact_phone: '+33 1 23 45 67 89',
          address: '123 Avenue de l\'Innovation, 75001 Paris, France',
          is_active: true,
          assigned_manager_id: null
        },
        {
          name: 'Green Tech Partners',
          description: 'Partenaire sp\u00e9cialis\u00e9 dans le financement de projets de transition \u00e9nerg\u00e9tique et environnementale',
          contact_email: 'contact@greentech-partners.com',
          contact_phone: '+33 1 98 76 54 32',
          address: '456 Rue de l\'\u00c9cologie, 69000 Lyon, France',
          is_active: true,
          assigned_manager_id: null
        },
        {
          name: 'Health Innovation Lab',
          description: 'Laboratoire d\'innovation d\u00e9di\u00e9 aux projets de sant\u00e9, biotechnologies et dispositifs m\u00e9dicaux',
          contact_email: 'lab@health-innovation.com',
          contact_phone: '+33 4 56 78 90 12',
          address: '789 Boulevard de la Sant\u00e9, 13000 Marseille, France',
          is_active: true,
          assigned_manager_id: null
        }
      ];

      for (const partner of defaultPartners) {
        const { data: existingPartner } = await supabase
          .from('partners')
          .select('id')
          .eq('name', partner.name)
          .maybeSingle();

        if (existingPartner) continue;

        const { error } = await supabase
          .from('partners')
          .insert([partner]);

        if (error) {
          logger.db.error(`Error creating partner ${partner.name}:`, error);
        }
      }
    } catch (error) {
      logger.db.error('Error creating default partners:', error);
    }
  }

  private static async createDefaultPrograms(): Promise<void> {
    if (supabase === null) {
      logger.db.warn('Supabase not available, skipping programs creation');
      return;
    }

    try {
      const { data: partners } = await supabase
        .from('partners')
        .select('id, name');

      if (!partners || partners.length === 0) {
        logger.db.warn('No partners found, skipping programs creation');
        return;
      }

      const { data: templates } = await supabase
        .from('form_templates')
        .select('id, name');

      const defaultPrograms = [
        {
          name: 'Innovation Technologique 2025',
          description: 'Programme de financement pour les projets d\'innovation technologique avec un fort potentiel de march\u00e9',
          partner_id: partners.find(p => p.name === 'ESP Impulse Innovation Fund')?.id || partners[0].id,
          form_template_id: templates?.find(t => t.name.includes('Num\u00e9rique'))?.id || null,
          budget: 2000000,
          start_date: '2025-01-01',
          end_date: '2025-12-31',
          is_active: true,
          manager_id: null,
          selection_criteria: [],
          evaluation_criteria: [],
          custom_ai_prompt: ''
        },
        {
          name: 'Transition \u00c9nerg\u00e9tique Durable',
          description: 'Programme d\u00e9di\u00e9 au financement de projets d\'\u00e9nergie renouvelable et d\'efficacit\u00e9 \u00e9nerg\u00e9tique',
          partner_id: partners.find(p => p.name === 'Green Tech Partners')?.id || partners[1]?.id || partners[0].id,
          form_template_id: templates?.find(t => t.name.includes('\u00c9nerg\u00e9tique'))?.id || null,
          budget: 3000000,
          start_date: '2025-02-01',
          end_date: '2026-01-31',
          is_active: true,
          manager_id: null,
          selection_criteria: [],
          evaluation_criteria: [],
          custom_ai_prompt: ''
        }
      ];

      for (const program of defaultPrograms) {
        const { data: existingProgram } = await supabase
          .from('programs')
          .select('id, name')
          .ilike('name', program.name.trim())
          .maybeSingle();

        if (existingProgram) continue;

        const { error } = await supabase
          .from('programs')
          .insert([program]);

        if (error) {
          logger.db.error(`Error creating program ${program.name}:`, error);
        }
      }
    } catch (error) {
      logger.db.error('Error creating default programs:', error);
    }
  }
}
