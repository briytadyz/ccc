import React, { useState, useRef } from 'react';
import { UploadCloud, X, Music, Film, ImageIcon, FileText, Edit2, Eye, Heart, Calendar } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useMediaPageEdit } from '../hooks/useMediaPageEdit';
import { useMyContent } from '../hooks/useMyContent';
import EditContentModal from '../components/EditContentModal';

const ALLOWED_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg'],
};

export default function Content() {
  const { user, profile } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contentType, setContentType] = useState('music-video');
  const [category, setCategory] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // My Content state using custom hook
  const { contentItems, loading: contentLoading, error: contentError, updateContentItem, removeContentItem } = useMyContent(user?.id);
  const [editingContent, setEditingContent] = useState<typeof contentItems[0] | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { editContent, deleteContent } = useMediaPageEdit();

  const getMediaType = (file: File): string => {
    if (ALLOWED_TYPES.image.includes(file.type)) return 'image';
    if (ALLOWED_TYPES.video.includes(file.type)) return 'video';
    if (ALLOWED_TYPES.audio.includes(file.type)) return 'audio';
    return 'unknown';
  };

  const isValidFile = (file: File): boolean => {
    const allAllowed = Object.values(ALLOWED_TYPES).flat();
    return allAllowed.includes(file.type);
  };

  const getFileIcon = (file: File) => {
    const type = getMediaType(file);
    switch (type) {
      case 'image':
        return <ImageIcon className="w-12 h-12 text-blue-400" />;
      case 'video':
        return <Film className="w-12 h-12 text-purple-400" />;
      case 'audio':
        return <Music className="w-12 h-12 text-green-400" />;
      default:
        return <UploadCloud className="w-12 h-12 text-gray-400" />;
    }
  };

  const handleFileSelect = (selectedFile: File | null) => {
    if (!selectedFile) return;

    if (!isValidFile(selectedFile)) {
      setError('File type not supported. Please upload an image, video, or audio file.');
      return;
    }

    if (selectedFile.size > 100 * 1024 * 1024) {
      setError('File must be smaller than 100MB');
      return;
    }

    setFile(selectedFile);
    setError(null);

    const type = getMediaType(selectedFile);
    
    if (type === 'image') {
      const reader = new FileReader();
      reader.onload = (e) => {
        setPreview(e.target?.result as string);
      };
      reader.readAsDataURL(selectedFile);
    } else {
      setPreview(null);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) handleFileSelect(selectedFile);
  };

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) handleFileSelect(droppedFile);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user || !profile) {
      setError('You must be logged in to upload content');
      return;
    }

    if (!title) {
      setError('Title is required');
      return;
    }

    if (!file) {
      setError('Please select a file');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('media_page_content')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('media_page_content')
        .getPublicUrl(fileName);

      const mediaType = getMediaType(file);
      let duration = undefined;
      
      if (mediaType === 'video') {
        duration = '0:00';
      } else if (mediaType === 'audio') {
        duration = '0:00';
      }

      const { data: insertedData, error: insertError } = await supabase.from('media_page_content').insert([
        {
          user_id: user.id,
          title,
          creator: profile.name,
          description: description || null,
          thumbnail_url: preview || publicUrlData.publicUrl,
          content_url: publicUrlData.publicUrl,
          type: contentType,
          category: category || null,
          duration,
          views_count: 0,
          like_count: 0,
          is_premium: false,
          status: 'published',
        },
      ]).select();

      if (insertError) throw insertError;

      // Add new content to the list without refetching
      if (insertedData && insertedData.length > 0) {
        updateContentItem(insertedData[0].id, insertedData[0]);
      }

      setSuccess(true);
      setTitle('');
      setDescription('');
      setFile(null);
      setPreview(null);
      setContentType('music-video');
      setCategory('');

      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload content');
    } finally {
      setLoading(false);
    }
  };

  const handleEditOpen = (content: typeof contentItems[0]) => {
    setEditingContent(content);
    setEditError(null);
  };

  const handleEditClose = () => {
    setEditingContent(null);
    setEditError(null);
  };

  const handleEditSave = async (payload: {
    title: string;
    description?: string;
    category?: string;
    is_premium?: boolean;
  }) => {
    if (!editingContent) return;

    setIsSaving(true);
    setEditError(null);

    const result = await editContent(editingContent.id, payload);

    if (result.success) {
      updateContentItem(editingContent.id, {
        title: payload.title,
        description: payload.description || '',
        category: payload.category || '',
        is_premium: payload.is_premium ?? false,
      });
      handleEditClose();
    } else {
      setEditError(result.error || 'Failed to save changes');
    }

    setIsSaving(false);
  };

  const handleDelete = async () => {
    if (!editingContent) return;

    setIsDeleting(true);
    setEditError(null);

    const result = await deleteContent(editingContent.id);

    if (result.success) {
      removeContentItem(editingContent.id);
      handleEditClose();
    } else {
      setEditError(result.error || 'Failed to delete content');
    }

    setIsDeleting(false);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="min-h-screen pt-20 pb-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Upload Section */}
        <div className="mb-12">
          <h1 className="text-4xl font-playfair font-bold text-white mb-2">Add Content</h1>
          <p className="text-gray-300 mb-8">Upload your creative work to share with the world.</p>

          <div className="glass-effect p-8 rounded-2xl">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-white mb-2">Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:ring-2 focus:ring-rose-400 focus:border-transparent transition-all"
                  placeholder="Enter a title for your content"
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-white mb-2">Description</label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:ring-2 focus:ring-rose-400 focus:border-transparent transition-all resize-none"
                  placeholder="Tell us more about your content"
                />
              </div>

              {/* Grid layout for type and category */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-white mb-2">Content Type *</label>
                  <select 
                    value={contentType} 
                    onChange={(e) => setContentType(e.target.value)}
                    className="w-full px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-rose-400 focus:border-transparent transition-all"
                  >
                    <option value="music-video" className="bg-gray-800">Music Video</option>
                    <option value="movie" className="bg-gray-800">Movie/Film</option>
                    <option value="audio-music" className="bg-gray-800">Audio/Music</option>
                    <option value="blog" className="bg-gray-800">Blog</option>
                    <option value="image" className="bg-gray-800">Image</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-white mb-2">Category</label>
                  <select 
                    value={category} 
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-rose-400 focus:border-transparent transition-all"
                  >
                    <option value="" className="bg-gray-800">Select a category</option>
                    <option value="music" className="bg-gray-800">Music</option>
                    <option value="movie" className="bg-gray-800">Movies</option>
                    <option value="documentary" className="bg-gray-800">Documentary</option>
                    <option value="lifestyle" className="bg-gray-800">Lifestyle</option>
                    <option value="interviews" className="bg-gray-800">Interviews</option>
                    <option value="photography" className="bg-gray-800">Photography</option>
                    <option value="art" className="bg-gray-800">Art</option>
                    <option value="design" className="bg-gray-800">Design</option>
                  </select>
                </div>
              </div>

              {/* File Upload */}
              <div>
                <label className="block text-sm font-medium text-white mb-2">Upload File *</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleInputChange}
                  className="hidden"
                />
                <div
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  className={`w-full px-6 pt-5 pb-6 border-2 border-dashed rounded-lg transition flex flex-col items-center justify-center gap-2 cursor-pointer ${
                    dragActive
                      ? 'border-rose-400 bg-rose-400/10'
                      : 'border-gray-600 hover:border-rose-400 hover:bg-rose-400/5'
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud className={`w-12 h-12 ${dragActive ? 'text-rose-400' : 'text-gray-400'}`} />
                  <span className={`font-medium ${dragActive ? 'text-rose-400' : 'text-gray-300'}`}>
                    {dragActive ? 'Drop your file here' : 'Click to upload or drag file'}
                  </span>
                  <span className="text-sm text-gray-500">Image, video, or audio (max 100MB)</span>
                </div>

                {file && (
                  <div className="mt-4 w-full">
                    <div className="flex items-center gap-3 p-3 bg-gray-900 rounded-lg border border-gray-700">
                      {getFileIcon(file)}
                      <div className="flex-1">
                        <p className="text-sm font-medium text-white truncate">{file.name}</p>
                        <p className="text-xs text-gray-400">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFile(null);
                          setPreview(null);
                        }}
                        className="p-1 hover:bg-gray-800 rounded transition-colors"
                      >
                        <X className="w-4 h-4 text-gray-400" />
                      </button>
                    </div>

                    {preview && (
                      <div className="mt-3 w-full h-40 rounded-lg overflow-hidden border border-gray-700">
                        <img
                          src={preview}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Error Message */}
              {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg">
                  <p className="text-red-400 text-sm">{error}</p>
                </div>
              )}

              {/* Success Message */}
              {success && (
                <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
                  <p className="text-green-400 text-sm">Content uploaded successfully! It will appear in your content list below.</p>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-rose-500 to-purple-600 text-white font-semibold rounded-xl hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Uploading...' : 'Upload Content'}
              </button>
            </form>
          </div>
        </div>

        {/* Your Content Section */}
        <div>
          <h2 className="text-3xl font-playfair font-bold text-white mb-2">Your Content</h2>
          <p className="text-gray-300 mb-8">Manage and edit your uploaded content</p>

          {/* Error Message */}
          {contentError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg">
              <p className="text-red-400">{contentError}</p>
            </div>
          )}

          {/* Loading State - only on initial load */}
          {contentLoading && contentItems.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-400">Loading your content...</p>
            </div>
          ) : contentItems.length > 0 ? (
            <div className="space-y-4">
              {contentItems.map((item) => (
                <div
                  key={item.id}
                  className="glass-effect p-4 rounded-xl hover:bg-white/5 transition-colors"
                >
                  <div className="flex flex-col md:flex-row gap-4">
                    {/* Thumbnail */}
                    <div className="md:w-40 md:h-24 flex-shrink-0">
                      <img
                        src={item.thumbnail_url}
                        alt={item.title}
                        className="w-full h-full object-cover rounded-lg"
                      />
                    </div>

                    {/* Content Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2">
                        <div>
                          <h3 className="text-lg font-semibold text-white truncate">{item.title}</h3>
                          {item.category && (
                            <p className="text-sm text-gray-400 capitalize">{item.category}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {item.is_premium && (
                            <span className="px-2 py-1 bg-yellow-400/20 text-yellow-400 text-xs font-bold rounded">
                              PREMIUM
                            </span>
                          )}
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            item.status === 'published'
                              ? 'bg-green-400/20 text-green-400'
                              : 'bg-gray-600/20 text-gray-400'
                          }`}>
                            {item.status === 'published' ? 'Published' : 'Draft'}
                          </span>
                        </div>
                      </div>

                      {item.description && (
                        <p className="text-sm text-gray-400 line-clamp-2 mb-3">
                          {item.description}
                        </p>
                      )}

                      {/* Stats */}
                      <div className="flex flex-wrap gap-4 text-sm text-gray-400 mb-3">
                        <div className="flex items-center gap-1">
                          <Eye className="w-4 h-4" />
                          <span>{item.views_count.toLocaleString()} views</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Heart className="w-4 h-4" />
                          <span>{item.like_count.toLocaleString()} likes</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          <span>{formatDate(item.created_at)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 md:flex-col">
                      <button
                        onClick={() => handleEditOpen(item)}
                        className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-rose-500 to-purple-600 text-white rounded-lg hover:shadow-lg transition-all text-sm font-medium"
                      >
                        <Edit2 className="w-4 h-4" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <Edit2 className="w-16 h-16 mx-auto mb-4" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">No content yet</h3>
              <p className="text-gray-400">Start by uploading your first piece of content above</p>
            </div>
          )}
        </div>
      </div>

      {/* Edit Modal */}
      {editingContent && (
        <EditContentModal
          isOpen={!!editingContent}
          title={editingContent.title}
          description={editingContent.description}
          category={editingContent.category}
          isPremium={editingContent.is_premium}
          onSave={handleEditSave}
          onDelete={handleDelete}
          onClose={handleEditClose}
          isSaving={isSaving}
          isDeleting={isDeleting}
          error={editError}
        />
      )}
    </div>
  );
}
