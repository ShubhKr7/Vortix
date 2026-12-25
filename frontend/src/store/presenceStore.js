import { create } from 'zustand';
import { io } from 'socket.io-client';

const usePresenceStore = create((set, get) => ({
  socket: null,
  currentWorkspaceId: null,
  users: {}, // { userId: { x, y, name } }
  videos: {}, // { userId: HTMLVideoElement }
  
  setVideo: (userId, element) => {
    set((state) => ({
      videos: { ...state.videos, [userId]: element }
    }));
  },
  
  initSocket: (token) => {
    if (get().socket) return;
    
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000', {
      auth: { token }
    });

    // Always (re)join the active workspace room on connect & reconnect
    socket.on('connect', () => {
      const wsId = get().currentWorkspaceId;
      if (wsId) {
        socket.emit('join_workspace', wsId);
      }
    });
    
    // Initial users in workspace
    socket.on('users_update', (workspaceUsers) => {
        const usersMap = {};
        workspaceUsers.forEach(u => {
          usersMap[u.userId] = u;
        });
        set({ users: usersMap });
    });

    // New user joined
    socket.on('user_joined', (userData) => {
      set((state) => ({
        users: { ...state.users, [userData.userId]: userData }
      }));
    });

    // Someone moved
    socket.on('user_moved', (userData) => {
      set((state) => ({
        users: { ...state.users, [userData.userId]: userData }
      }));
    });
    
    socket.on('user_left', (userId) => {
      set((state) => {
        const newUsers = { ...state.users };
        const newVideos = { ...state.videos };
        delete newUsers[userId];
        delete newVideos[userId];
        return { users: newUsers, videos: newVideos };
      });
    });
    
    set({ socket });
  },
  
  joinWorkspace: (workspaceId) => {
    set({ currentWorkspaceId: workspaceId });
    const socket = get().socket;
    if (socket && socket.connected) {
      socket.emit('join_workspace', workspaceId);
    }
  },
  
  move: (x, y) => {
    const socket = get().socket;
    if (socket) {
      socket.emit('move', { x, y });
    }
  },
  
  disconnect: () => {
    const socket = get().socket;
    if (socket) {
      socket.disconnect();
      set({ socket: null, currentWorkspaceId: null, users: {}, videos: {} });
    }
  }
}));

export default usePresenceStore;
