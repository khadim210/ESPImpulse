import { supabase } from './supabaseService';

export interface LoginHistoryEntry {
  id: string;
  userId: string | null;
  email: string;
  userAgent: string | null;
  createdAt: Date;
  userName?: string | null;
}

export const LoginHistoryService = {
  async recordLogin(): Promise<void> {
    try {
      const { error } = await supabase.rpc('record_login');
      if (error) {
        console.error('Error recording login:', error);
      }
    } catch (error) {
      console.error('Error recording login:', error);
    }
  },

  async getLoginHistory(limit: number = 200, offset: number = 0): Promise<LoginHistoryEntry[]> {
    try {
      const { data, error } = await supabase
        .from('login_history')
        .select(`
          id,
          user_id,
          email,
          user_agent,
          created_at,
          user:profiles(name)
        `)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        console.error('Error fetching login history:', error);
        return [];
      }

      return (data || []).map((entry: any) => ({
        id: entry.id,
        userId: entry.user_id,
        email: entry.email,
        userAgent: entry.user_agent,
        createdAt: new Date(entry.created_at),
        userName: entry.user?.name ?? null,
      }));
    } catch (error) {
      console.error('Error fetching login history:', error);
      return [];
    }
  },
};
