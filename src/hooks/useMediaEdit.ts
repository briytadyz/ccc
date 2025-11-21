import { supabase } from '../lib/supabase';

interface EditMediaPayload {
  title: string;
  description?: string;
  category?: string;
}

interface UseMediaEditResult {
  isOperating: boolean;
  error: string | null;
  editMedia: (mediaId: string, payload: EditMediaPayload) => Promise<{ success: boolean }>;
  deleteMedia: (mediaId: string) => Promise<{ success: boolean }>;
}

export function useMediaEdit(): UseMediaEditResult {
  const editMedia = async (mediaId: string, payload: EditMediaPayload) => {
    try {
      const { error } = await supabase
        .from('media_items')
        .update({
          title: payload.title,
          description: payload.description || null,
          category: payload.category || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', mediaId);

      if (error) {
        console.error('Edit error:', error);
        return { success: false };
      }

      return { success: true };
    } catch (err) {
      console.error('Edit media error:', err);
      return { success: false };
    }
  };

  const deleteMedia = async (mediaId: string) => {
    try {
      // 1. Fetch the media item to get the storage path
      const { data: mediaItem, error: fetchError } = await supabase
        .from('media_items')
        .select('thumbnail_url')
        .eq('id', mediaId)
        .single();

      if (fetchError || !mediaItem) {
        console.error('Failed to fetch media item:', fetchError);
        return { success: false };
      }

      // 2. Check if URL is from Supabase Storage
      // URL format: https://project.supabase.co/storage/v1/object/public/media/{userId}/{fileName}
      const isSupabaseStorageUrl = mediaItem.thumbnail_url.includes('/storage/v1/object/public/media/');

      if (isSupabaseStorageUrl) {
        // 3. Extract storage path from thumbnail_url
        const urlParts = mediaItem.thumbnail_url.split('/storage/v1/object/public/media/');
        const storagePath = urlParts[1];

        // 4. Delete from storage first
        const { error: storageError } = await supabase.storage
          .from('media')
          .remove([storagePath]);

        if (storageError) {
          console.error('Storage deletion error:', storageError);
          // Continue with DB deletion even if storage deletion fails
          // (file might already be deleted, and we don't want orphaned DB records)
        }
      } else {
        // External URL - can't delete from storage, just log it
        console.log('Skipping storage deletion for external URL:', mediaItem.thumbnail_url);
      }

      // 5. Delete from database
      const { error: dbError } = await supabase
        .from('media_items')
        .delete()
        .eq('id', mediaId);

      if (dbError) {
        console.error('Database deletion error:', dbError);
        return { success: false };
      }

      return { success: true };
    } catch (err) {
      console.error('Delete media error:', err);
      return { success: false };
    }
  };

  return {
    isOperating: false,
    error: null,
    editMedia,
    deleteMedia,
  };
}
