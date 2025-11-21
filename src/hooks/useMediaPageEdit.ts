import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export interface EditContentPayload {
  title: string;
  description?: string;
  category?: string;
  is_premium?: boolean;
}

export interface EditResult {
  success: boolean;
  error?: string;
}

export function useMediaPageEdit() {
  const [isOperating, setIsOperating] = useState<Set<string>>(new Set());

  const editContent = useCallback(
    async (contentId: string, payload: EditContentPayload): Promise<EditResult> => {
      if (isOperating.has(contentId)) {
        return {
          success: false,
          error: 'Operation in progress',
        };
      }

      setIsOperating((prev) => new Set(prev).add(contentId));

      try {
        const { error } = await supabase
          .from('media_page_content')
          .update({
            title: payload.title,
            description: payload.description || null,
            category: payload.category || null,
            is_premium: payload.is_premium ?? false,
          })
          .eq('id', contentId);

        if (error) throw error;

        return { success: true };
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to edit content';
        console.error('Error editing content:', err);

        return {
          success: false,
          error: errorMessage,
        };
      } finally {
        setIsOperating((prev) => {
          const next = new Set(prev);
          next.delete(contentId);
          return next;
        });
      }
    },
    [isOperating]
  );

  const deleteContent = useCallback(
    async (contentId: string): Promise<EditResult> => {
      if (isOperating.has(contentId)) {
        return {
          success: false,
          error: 'Operation in progress',
        };
      }

      setIsOperating((prev) => new Set(prev).add(contentId));

      try {
        const { error } = await supabase
          .from('media_page_content')
          .update({ status: 'archived' })
          .eq('id', contentId);

        if (error) throw error;

        return { success: true };
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to delete content';
        console.error('Error deleting content:', err);

        return {
          success: false,
          error: errorMessage,
        };
      } finally {
        setIsOperating((prev) => {
          const next = new Set(prev);
          next.delete(contentId);
          return next;
        });
      }
    },
    [isOperating]
  );

  return { editContent, deleteContent, isOperating };
}
