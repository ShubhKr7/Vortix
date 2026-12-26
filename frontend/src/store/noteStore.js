import { create } from 'zustand';
import api from '@/lib/api';

const useNoteStore = create((set) => ({
  notes: [],
  isNotesOpen: false,
  isLoading: false,
  error: null,

  setNotesOpen: (isOpen) => set({ isNotesOpen: isOpen, error: null }),

  fetchNotes: async (workspaceId) => {
    if (!workspaceId) return;
    set({ isLoading: true, error: null });
    try {
      const { data } = await api.get(`/notes/workspace/${workspaceId}`);
      set({ notes: data, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error: err.response?.data?.error || 'Failed to load notes',
      });
    }
  },

  createNote: async ({ workspaceId, visibility, group, content, color }) => {
    const { data } = await api.post('/notes', {
      workspaceId,
      visibility,
      group,
      content,
      color,
    });
    set((state) => ({
      notes: [data, ...state.notes.filter((n) => n._id !== data._id)],
    }));
    return data;
  },

  updateNote: async (noteId, updates) => {
    const { data } = await api.put(`/notes/${noteId}`, updates);
    set((state) => ({
      notes: state.notes.map((n) => (n._id === data._id ? data : n)),
    }));
    return data;
  },

  deleteNote: async (noteId) => {
    await api.delete(`/notes/${noteId}`);
    set((state) => ({
      notes: state.notes.filter((n) => n._id !== noteId),
    }));
  },

  shareNote: async (noteId, userIds) => {
    const { data } = await api.post(`/notes/${noteId}/share`, { userIds });
    set((state) => ({
      notes: state.notes.map((n) => (n._id === data._id ? data : n)),
    }));
    return data;
  },

  resetNotes: () => {
    set({ notes: [], isNotesOpen: false, error: null });
  },
}));

export default useNoteStore;
