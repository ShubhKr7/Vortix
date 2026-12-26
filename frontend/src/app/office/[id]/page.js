"use client";
import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import useAuthStore from "@/store/authStore";
import useWorkspaceStore from "@/store/workspaceStore";
import usePresenceStore from "@/store/presenceStore";
import useMeetingStore from "@/store/meetingStore";
import useNoteStore from "@/store/noteStore";
import VirtualOffice from "@/components/Office/VirtualOffice";
import MemberSearchModal from "@/components/Office/MemberSearchModal";
import MeetingsModal from "@/components/Office/MeetingsModal";
import NotesModal from "@/components/Office/NotesModal";
import MeetingRoom from "@/components/Meeting/MeetingRoom";
import { ArrowLeft, Users, Shield, Copy, Check, Loader2, Mic, MicOff, Search, Video, VideoOff, MonitorUp, StickyNote } from "lucide-react";
import api from "@/lib/api";

export default function OfficePage() {
  const { id } = useParams();
  const router = useRouter();
  const canvasRef = useRef(null);
  const { user, token, isAuthenticated } = useAuthStore();
  const { currentWorkspace, setCurrentWorkspace } = useWorkspaceStore();
  const { initSocket, joinWorkspace, disconnect, users, socket } = usePresenceStore();
  const {
    meetings,
    activeMeeting,
    isMeetingsOpen,
    setMeetingsOpen,
    fetchMeetings,
    handleMeetingEnded,
    resetMeetings,
  } = useMeetingStore();
  const {
    notes,
    isNotesOpen,
    setNotesOpen,
    fetchNotes,
    resetNotes,
  } = useNoteStore();
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    const loadWorkspace = async () => {
      try {
        const { data } = await api.get(`/workspaces/${id}`);
        setCurrentWorkspace(data);
        initSocket(token);
        joinWorkspace(id);
        fetchMeetings(id);
        fetchNotes(id);
        setLoading(false);
      } catch (err) {
        console.error("Failed to load workspace", err);
        router.push("/dashboard");
      }
    };

    loadWorkspace();

    return () => {
      disconnect();
      resetMeetings();
      resetNotes();
    };
  }, [id, isAuthenticated, token, initSocket, joinWorkspace, disconnect, setCurrentWorkspace, fetchMeetings, resetMeetings, fetchNotes, resetNotes, router]);

  // Listen for real-time meeting & public note updates over Socket.IO
  useEffect(() => {
    if (!socket || !id) return;

    const onMeetingsUpdated = () => {
      fetchMeetings(id);
    };
    const onNotesUpdated = () => {
      fetchNotes(id);
    };
    const onMeetingEnded = ({ meetingId, endedBy }) => {
      handleMeetingEnded(meetingId);
      setToast(`${endedBy || "An employee"} ended the meeting`);
      setTimeout(() => setToast(null), 4000);
    };

    socket.on("connect", onMeetingsUpdated);
    socket.on("connect", onNotesUpdated);
    socket.on("meetings_updated", onMeetingsUpdated);
    socket.on("notes_updated", onNotesUpdated);
    socket.on("meeting_ended", onMeetingEnded);

    return () => {
      socket.off("connect", onMeetingsUpdated);
      socket.off("connect", onNotesUpdated);
      socket.off("meetings_updated", onMeetingsUpdated);
      socket.off("notes_updated", onNotesUpdated);
      socket.off("meeting_ended", onMeetingEnded);
    };
  }, [socket, id, fetchMeetings, fetchNotes, handleMeetingEnded]);

  const copyInvite = () => {
    navigator.clipboard.writeText(currentWorkspace?.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTeleport = (targetMember) => {
    if (canvasRef.current) {
      // Offset slightly so we don't land exactly on top
      const targetX = targetMember.x + 60;
      const targetY = targetMember.y;
      canvasRef.current.teleportTo(targetX, targetY);
    }
  };

  if (loading) return (
    <div className="flex h-screen items-center justify-center bg-slate-950">
      <Loader2 className="animate-spin text-blue-500" size={48} />
    </div>
  );

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-50 overflow-hidden">
      {/* Top Bar */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md flex items-center justify-between px-6 z-20 shadow-lg">
        <div className="flex items-center space-x-6">
          <button onClick={() => router.push("/dashboard")} className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white">
            <ArrowLeft size={20} />
          </button>
          <div className="flex items-center space-x-3">
             <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-600/20">
                <Shield size={16} className="text-white" />
             </div>
             <div>
                <h1 className="text-sm font-bold tracking-widest uppercase text-slate-100">{currentWorkspace?.name}</h1>
                <p className="text-[10px] text-slate-500 font-mono tracking-tighter">ID: {id}</p>
             </div>
          </div>
        </div>

        <div className="flex items-center space-x-4">
           <button 
             onClick={() => setMuted(!muted)} 
             className={`flex items-center space-x-2 px-4 py-2 rounded-full font-semibold text-xs transition-all ring-1 ring-white/10 ${muted ? "bg-red-600/20 text-red-400 hover:bg-red-600/30 ring-red-500/30" : "bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 ring-emerald-500/30"}`}
           >
             {muted ? <MicOff size={14} /> : <Mic size={14} />}
             <span>{muted ? "MUTED" : "UNMUTED"}</span>
           </button>

           <button 
             onClick={() => setCameraEnabled(!cameraEnabled)} 
             className={`flex items-center space-x-2 px-4 py-2 rounded-full font-semibold text-xs transition-all ring-1 ring-white/10 ${!cameraEnabled ? "bg-red-600/20 text-red-400 hover:bg-red-600/30 ring-red-500/30" : "bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 ring-emerald-500/30"}`}
           >
             {!cameraEnabled ? <VideoOff size={14} /> : <Video size={14} />}
             <span>{cameraEnabled ? "CAM ON" : "CAM OFF"}</span>
           </button>

           <div className="h-8 w-[1px] bg-slate-800 hidden sm:block"></div>

           <button onClick={copyInvite} className="flex items-center space-x-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-full transition-all text-xs font-semibold ring-1 ring-white/5 active:scale-95">
             {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
             <span>{copied ? "COPIED" : `INVITE: ${currentWorkspace?.inviteCode}`}</span>
           </button>
           
           <div className="h-8 w-[1px] bg-slate-800 hidden md:block"></div>

           {/* Members Avatars - Clickable to open search */}
           <button 
             onClick={() => setIsSearchOpen(true)}
             className="flex items-center space-x-3 bg-slate-800/50 hover:bg-slate-800 p-1.5 px-3 rounded-full border border-white/5 transition-all active:scale-95 group"
           >
             <div className="flex -space-x-2">
               {Object.values(users).slice(0, 3).map((m, i) => (
                  <div key={i} className="w-7 h-7 rounded-full border-2 border-slate-900 bg-blue-600 flex items-center justify-center text-[10px] font-bold text-white shadow-lg" title={m.name}>
                    {m.name.charAt(0).toUpperCase()}
                  </div>
               ))}
               {Object.keys(users).length > 3 && (
                  <div className="w-7 h-7 rounded-full border-2 border-slate-900 bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-300">
                    +{Object.keys(users).length - 3}
                  </div>
               )}
             </div>
             <Search size={14} className="text-slate-500 group-hover:text-blue-400 transition-colors" />
           </button>
        </div>
      </header>

      {/* Main Area */}
      <main className="flex-1 relative bg-[radial-gradient(circle_at_center,_rgba(30,41,59,0.3)_0%,_transparent_70%)]">
        {/* Side Buttons: Meetings & Notes */}
        <div className="absolute left-6 top-20 z-10 flex flex-col gap-2.5">
          <button
            onClick={() => setMeetingsOpen(true)}
            className="glass px-4 py-3 rounded-xl glow hover:scale-105 active:scale-95 transition-all text-indigo-300 flex items-center space-x-2 border border-indigo-500/30"
            title="Private Meetings & Screen Share"
          >
            <MonitorUp size={18} />
            <span className="text-[10px] font-bold uppercase tracking-widest">Meetings</span>
            {meetings.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-extrabold leading-none">
                {meetings.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setNotesOpen(true)}
            className="glass px-4 py-3 rounded-xl glow hover:scale-105 active:scale-95 transition-all text-amber-300 flex items-center space-x-2 border border-amber-500/30"
            title="Private & Public Sticky Notes"
          >
            <StickyNote size={18} />
            <span className="text-[10px] font-bold uppercase tracking-widest">Notes</span>
            {notes.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold leading-none">
                {notes.length}
              </span>
            )}
          </button>
        </div>

        <VirtualOffice 
          ref={canvasRef} 
          workspaceId={id} 
          muted={muted} 
          cameraEnabled={cameraEnabled} 
          paused={!!activeMeeting}
        />
      </main>
      
      {/* Legend / Status */}
      <div className="absolute bottom-6 right-6 z-10 glass p-5 rounded-2xl glow max-w-xs transition-all hover:translate-y-[-4px]">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 border-b border-slate-800 pb-2">Status Panel</h4>
          <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Connected Users</span>
                  <span className="text-blue-400 font-bold flex items-center"><Users size={12} className="mr-1" /> {Object.keys(users).length}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Network Latency</span>
                  <span className="text-emerald-400 font-bold">24ms</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Audio Stream</span>
                  <span className={muted ? "text-red-400 font-bold" : "text-emerald-400 font-bold"}>{muted ? "Standby" : "Active"}</span>
              </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800">
              <p className="text-[10px] text-white leading-relaxed italic">Use arrow keys or click to move on the grid. Proximity audio connects automatically.</p>
          </div>
      </div>

      <MemberSearchModal 
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        users={users}
        onTeleport={handleTeleport}
        currentUserId={user?.id || user?._id}
      />

      <MeetingsModal
        isOpen={isMeetingsOpen}
        onClose={() => setMeetingsOpen(false)}
        workspaceId={id}
        workspaceMembers={currentWorkspace?.members || []}
        currentUserId={user?.id || user?._id}
      />

      <NotesModal
        isOpen={isNotesOpen}
        onClose={() => setNotesOpen(false)}
        workspaceId={id}
        workspaceMembers={currentWorkspace?.members || []}
        currentUserId={user?.id || user?._id}
      />

      {activeMeeting && (
        <MeetingRoom
          meeting={activeMeeting}
          workspaceMembers={currentWorkspace?.members || []}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[150] px-5 py-3 rounded-2xl bg-slate-900 border border-slate-700 text-slate-100 text-sm font-medium shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
