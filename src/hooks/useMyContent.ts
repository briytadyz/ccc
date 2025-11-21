import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';

export interface ContentItem {
  id: string;
  title: string;
  description?: string;
  category?: string;
  thumbnail_url: string;
  like_count: number;
  views_count: number;
  is_premium: boolean;
  status: string;
  type: string;
  created_at: string;
}

export function useMyContent(userId: string | undefined) {
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const fetchUserContent = useCallback(async () => {
    if (!userId) return;

    try {
      const { data, error: fetchError } = await supabase
        .from('media_page_content')
        .select('*')
        .eq('user_id', userId)
        .neq('status', 'archived')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      setContentItems(data || []);
      setError(null);
    } catch (err) {
      console.error('Error fetching content:', err);
      setError('Failed to load your content');
    } finally {
      setLoading(false);
      hasLoadedRef.current = true;
    }
  }, [userId]);

  useEffect(() => {
    if (!hasLoadedRef.current && userId) {
      fetchUserContent();
    }
  }, [userId, fetchUserContent]);

  useEffect(() => {
    if (!userId) return;

    const contentChannel = supabase
      .channel('public:media_page_content')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'media_page_content',
          filter: `user_id=eq.${userId}`,
        },
        (payload: any) => {
          setContentItems((prev) =>
            prev.map((item) =>
              item.id === payload.new.id
                ? {
                    ...item,
                    like_count: payload.new.like_count,
                    views_count: payload.new.views_count,
                  }
                : item
            )
          );
        }
      )
      .subscribe();

    return () => {
      contentChannel.unsubscribe();
    };
  }, [userId]);

  const updateContentItem = useCallback((id: string, updates: Partial<ContentItem>) => {
    setContentItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, ...updates } : item
      )
    );
  }, []);

  const removeContentItem = useCallback((id: string) => {
    setContentItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return {
    contentItems,
    loading,
    error,
    updateContentItem,
    removeContentItem,
    refetch: fetchUserContent,
  };
}
