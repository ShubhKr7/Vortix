"use client";
import React, { useState, useEffect } from "react";
import {
  X,
  Video,
  Plus,
  Lock,
  Users,
  Check,
  UserPlus,
  Trash2,
  Loader2,
} from "lucide-react";
import useMeetingStore from "@/store/meetingStore";

export default function MeetingsModal({
  isOpen,
  onClose,
  workspaceId,
  workspaceMembers = [],
  currentUserId,
}) {
  const {
    meetings,
    isLoading,
    error,
    fetchMeetings,
    createMeeting,
    inviteToMeeting,
    endMeeting,
    joinMeeting,
  } = useMeetingStore();

  const [tab, setTab] = useState("active"); // "active" | "new"
  const [title, setTitle] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [invitingMeetingId, setInvitingMeetingId] = useState(null);
  const [inviteSelection, setInviteSelection] = useState([]);

  useEffect(() => {
    if (isOpen && workspaceId) {
      fetchMeetings(workspaceId);
    }
  }, [isOpen, workspaceId, fetchMeetings]);

  if (!isOpen) return null;

  const otherMembers = workspaceMembers.filter(
    (m) => (m._id || m.id)?.toString() !== currentUserId?.toString()
  );

  const toggleSelect = (id, list, setter) => {
    if (list.includes(id)) {
      setter(list.filter((item) => item !== id));
    } else {
      setter([...list, id]);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError("Please enter a meeting title");
      return;
    }
    setFormError("");
    setSubmitting(true);
    try {
      const meeting = await createMeeting({
        workspaceId,
        title: trimmed,
        invitedUserIds: selectedIds,
      });
      setTitle("");
      setSelectedIds([]);
      setTab("active");
      joinMeeting(meeting);
    } catch (err) {
      setFormError(err.response?.data?.error || "Failed to create meeting");
    } finally {
      setSubmitting(false);
    }
  };

  const handleInviteMore = async (meetingId) => {
    if (inviteSelection.length === 0) return;
    setSubmitting(true);
    try {
      await inviteToMeeting(meetingId, inviteSelection);
      setInvitingMeetingId(null);
      setInviteSelection([]);
    } catch (err) {
      setFormError(err.response?.data?.error || "Failed to invite members");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnd = async (meetingId) => {
    try {
      await endMeeting(meetingId);
    } catch (err) {
      setFormError(err.response?.data?.error || "Failed to end meeting");
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="bg-slate-900/95 border border-slate-700 w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-indigo-600/15 to-transparent">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center tracking-tight">
              <Video size={20} className="mr-2 text-indigo-400" /> Meetings
            </h2>
            <p className="text-xs text-slate-400 mt-1 flex items-center">
              <Lock size={11} className="mr-1 text-emerald-400" />
              Private meetings — only the host and invited members can see or join
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-800 rounded-xl transition-all text-slate-400 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 flex space-x-2 border-b border-slate-800">
          <button
            onClick={() => {
              setTab("active");
              setFormError("");
            }}
            className={`pb-3 px-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
              tab === "active"
                ? "border-indigo-500 text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            Active Meetings ({meetings.length})
          </button>
          <button
            onClick={() => {
              setTab("new");
              setFormError("");
            }}
            className={`pb-3 px-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center space-x-1 ${
              tab === "new"
                ? "border-indigo-500 text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            <Plus size={14} />
            <span>New Meeting</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {(error || formError) && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
              {formError || error}
            </div>
          )}

          {tab === "active" ? (
            isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="animate-spin text-indigo-400" size={28} />
              </div>
            ) : meetings.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-800 rounded-2xl">
                <Video size={36} className="mx-auto text-slate-700 mb-3" />
                <p className="text-slate-400 text-sm font-medium">
                  No active meetings for you right now
                </p>
                <button
                  onClick={() => setTab("new")}
                  className="mt-4 inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all"
                >
                  <Plus size={14} />
                  <span>Start a Meeting</span>
                </button>
              </div>
            ) : (
              meetings.map((meeting) => {
                const isHost =
                  (meeting.hostId?._id || meeting.hostId)?.toString() ===
                  currentUserId?.toString();
                const invitedIds = (meeting.invitedUserIds || []).map((u) =>
                  (u._id || u).toString()
                );
                const uninvitedMembers = otherMembers.filter(
                  (m) => !invitedIds.includes((m._id || m.id).toString())
                );
                const showInvitePanel = invitingMeetingId === meeting._id;

                return (
                  <div
                    key={meeting._id}
                    className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                          <h3 className="font-bold text-white truncate">
                            {meeting.title}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          Host:{" "}
                          <span className="text-slate-200 font-medium">
                            {meeting.hostId?.name || "Unknown"}
                            {isHost ? " (You)" : ""}
                          </span>
                        </p>
                        <div className="flex items-center flex-wrap gap-1.5 mt-2">
                          <Users size={12} className="text-slate-500 mr-0.5" />
                          {(meeting.invitedUserIds || []).map((u) => (
                            <span
                              key={u._id || u}
                              className="px-2 py-0.5 text-[10px] rounded-full bg-slate-900 text-slate-300 border border-slate-700"
                            >
                              {u.name || "Member"}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        <button
                          onClick={() => joinMeeting(meeting)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all"
                        >
                          Join
                        </button>
                      </div>
                    </div>

                    {isHost && (
                      <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between">
                        <button
                          onClick={() => {
                            setInvitingMeetingId(showInvitePanel ? null : meeting._id);
                            setInviteSelection([]);
                          }}
                          className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center space-x-1 font-medium"
                        >
                          <UserPlus size={13} />
                          <span>{showInvitePanel ? "Cancel" : "Invite Employees"}</span>
                        </button>
                      </div>
                    )}

                    {isHost && showInvitePanel && (
                      <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700 space-y-2">
                        {uninvitedMembers.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            All workspace members are already invited.
                          </p>
                        ) : (
                          <>
                            <div className="max-h-32 overflow-y-auto space-y-1">
                              {uninvitedMembers.map((member) => {
                                const mid = (member._id || member.id).toString();
                                const checked = inviteSelection.includes(mid);
                                return (
                                  <button
                                    key={mid}
                                    type="button"
                                    onClick={() =>
                                      toggleSelect(mid, inviteSelection, setInviteSelection)
                                    }
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all ${
                                      checked
                                        ? "bg-indigo-600/20 border border-indigo-500/40 text-white"
                                        : "bg-slate-800/50 border border-transparent text-slate-300 hover:bg-slate-800"
                                    }`}
                                  >
                                    <span>{member.name}</span>
                                    {checked && <Check size={14} className="text-indigo-400" />}
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              disabled={submitting || inviteSelection.length === 0}
                              onClick={() => handleInviteMore(meeting._id)}
                              className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold"
                            >
                              Send Invite ({inviteSelection.length})
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : (
            <form onSubmit={handleCreate} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Meeting Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Product Sync / Design Review"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Invite Employees ({selectedIds.length} selected)
                </label>
                {otherMembers.length === 0 ? (
                  <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-950 border border-slate-800">
                    No other employees in this workspace yet. You can still start the
                    meeting and invite them later.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                    {otherMembers.map((member) => {
                      const mid = (member._id || member.id).toString();
                      const checked = selectedIds.includes(mid);
                      return (
                        <button
                          key={mid}
                          type="button"
                          onClick={() => toggleSelect(mid, selectedIds, setSelectedIds)}
                          className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left ${
                            checked
                              ? "bg-indigo-600/20 border-indigo-500/50 text-white"
                              : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-indigo-300">
                              {member.name?.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-semibold">{member.name}</p>
                              <p className="text-[11px] text-slate-500">{member.email}</p>
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              checked
                                ? "bg-indigo-600 border-indigo-500 text-white"
                                : "border-slate-600"
                            }`}
                          >
                            {checked && <Check size={13} />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center space-x-2 transition-all shadow-lg shadow-indigo-600/20"
              >
                {submitting ? (
                  <Loader2 className="animate-spin" size={16} />
                ) : (
                  <Video size={16} />
                )}
                <span>{submitting ? "Starting..." : "Start Private Meeting"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
