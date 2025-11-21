import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

interface UserStats {
  portfolio_views: number;
  followers: number;
  rating: number;
  loyalty_points: number;
}

export function useUserStats() {
  const { user } = useAuth();
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchStats = async () => {
      try {
        const { data, error: err } = await supabase
          .from('profiles')
          .select('portfolio_views, followers, rating, loyalty_points')
          .eq('id', user.id)
          .single();

        if (err) throw err;

        setStats({
          portfolio_views: data?.portfolio_views || 0,
          followers: data?.followers || 0,
          rating: data?.rating || 0,
          loyalty_points: data?.loyalty_points || 0,
        });
      } catch (err: any) {
        setError(err.message);
        setStats({
          portfolio_views: 0,
          followers: 0,
          rating: 0,
          loyalty_points: user.loyaltyPoints || 0,
        });
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [user]);

  return { stats, loading, error };
}
