import { create } from 'zustand';
import api from '@/lib/api';

const useMeetingStore = create((set, get) => ({
  meetings: [],
  activeMeeting: null,
  isMeetingsOpen: false,
  isLoading: false,
  error: null,

  setMeetingsOpen: (isOpen) => set({ isMeetingsOpen: isOpen, error: null }),

  fetchMeetings: async (workspaceId) => {
    if (!workspaceId) return;
    set({ isLoading: true, error: null });
    try {
      const { data } = await api.get(`/meetings/workspace/${workspaceId}`);
      set({ meetings: data, isLoading: false });

      // Keep activeMeeting metadata fresh if still active
      const current = get().activeMeeting;
      if (current) {
        const updated = data.find((m) => m._id === current._id);
        if (updated) {
          set({ activeMeeting: updated });
        }
      }
    } catch (err) {
      set({
        isLoading: false,
        error: err.response?.data?.error || 'Failed to load meetings',
      });
    }
  },

  createMeeting: async ({ workspaceId, title, invitedUserIds }) => {
    const { data } = await api.post('/meetings', {
      workspaceId,
      title,
      invitedUserIds,
    });
    set((state) => ({
      meetings: [data, ...state.meetings.filter((m) => m._id !== data._id)],
    }));
    return data;
  },

  inviteToMeeting: async (meetingId, userIds) => {
    const { data } = await api.post(`/meetings/${meetingId}/invite`, { userIds });
    set((state) => ({
      meetings: state.meetings.map((m) => (m._id === data._id ? data : m)),
      activeMeeting: state.activeMeeting?._id === data._id ? data : state.activeMeeting,
    }));
    return data;
  },

  endMeeting: async (meetingId) => {
    await api.post(`/meetings/${meetingId}/end`);
    set((state) => ({
      meetings: state.meetings.filter((m) => m._id !== meetingId),
      activeMeeting: state.activeMeeting?._id === meetingId ? null : state.activeMeeting,
    }));
  },

  joinMeeting: (meeting) => {
    set({ activeMeeting: meeting, isMeetingsOpen: false });
  },

  leaveMeeting: () => {
    set({ activeMeeting: null });
  },

  handleMeetingEnded: (meetingId) => {
    set((state) => ({
      meetings: state.meetings.filter((m) => m._id !== meetingId),
      activeMeeting: state.activeMeeting?._id === meetingId ? null : state.activeMeeting,
    }));
  },

  resetMeetings: () => {
    set({ meetings: [], activeMeeting: null, isMeetingsOpen: false, error: null });
  },
}));

export default useMeetingStore;
