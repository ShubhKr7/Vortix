"use client";
import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  StickyNote,
  Plus,
  Search,
  Globe,
  Lock,
  Pencil,
  Trash2,
  Check,
  Loader2,
  FolderPlus,
  Share2,
} from "lucide-react";
import useNoteStore from "@/store/noteStore";

const MIRO_COLORS = {
  yellow: {
    bg: "#FFF3A3",
    fold: "#E9D974",
    swatch: "#F5D93A",
    text: "#1F2937",
  },
  pink: {
    bg: "#FFCEE0",
    fold: "#EFA9C3",
    swatch: "#F48CB2",
    text: "#1F2937",
  },
  blue: {
    bg: "#C6E5FF",
    fold: "#9CC9F0",
    swatch: "#6DB8F7",
    text: "#1F2937",
  },
  green: {
    bg: "#D0F0C0",
    fold: "#A7D993",
    swatch: "#7CC766",
    text: "#1F2937",
  },
  purple: {
    bg: "#E4D4FF",
    fold: "#C5ADEF",
    swatch: "#A682EA",
    text: "#1F2937",
  },
  orange: {
    bg: "#FFD9A8",
    fold: "#EEB773",
    swatch: "#F5A64B",
    text: "#1F2937",
  },
};

const COLOR_KEYS = Object.keys(MIRO_COLORS);

function StickyCard({
  note,
  currentUserId,
  onView,
  onEdit,
  onDelete,
  onShare,
  workspaceMembers = [],
}) {
  const [isSharing, setIsSharing] = useState(false);
  const [sharedSelection, setSharedSelection] = useState([]);
  const [saving, setSaving] = useState(false);

  const palette = MIRO_COLORS[note.color] || MIRO_COLORS.yellow;
  const isOwner =
    (note.authorId?._id || note.authorId)?.toString() === currentUserId?.toString();
  const isPrivate = note.visibility === "private";
  const sharedList = note.sharedWith || [];
  const otherMembers = workspaceMembers.filter(
    (m) => (m._id || m.id)?.toString() !== currentUserId?.toString()
  );

  const openShare = () => {
    setSharedSelection(sharedList.map((u) => (u._id || u).toString()));
    setIsSharing(true);
  };

  const handleSaveShare = async () => {
    setSaving(true);
    try {
      await onShare(note._id, sharedSelection);
      setIsSharing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={() => {
        if (!isSharing) onView(note);
      }}
      className="relative group flex flex-col justify-between p-4 min-h-[190px] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl"
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
        boxShadow:
          "0 6px 14px rgba(0,0,0,0.28), 0 1px 3px rgba(0,0,0,0.18)",
        borderRadius: "2px 2px 18px 2px",
      }}
    >
      {/* Subtle Miro folded bottom-right corner */}
      <div
        className="pointer-events-none absolute bottom-0 right-0 w-5 h-5"
        style={{
          background: `linear-gradient(135deg, ${palette.fold} 50%, rgba(15,23,42,0.85) 50%)`,
          borderTopLeftRadius: "4px",
        }}
      />

      {isSharing ? (
        <div className="flex flex-col flex-1 gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1">
              <Share2 size={12} /> Share Private Note
            </span>
          </div>
          {otherMembers.length === 0 ? (
            <p className="text-xs text-slate-700 py-2">
              No other employees in this workspace yet.
            </p>
          ) : (
            <div className="flex-1 max-h-32 overflow-y-auto space-y-1 pr-1">
              {otherMembers.map((member) => {
                const mid = (member._id || member.id).toString();
                const checked = sharedSelection.includes(mid);
                return (
                  <button
                    key={mid}
                    type="button"
                    onClick={() =>
                      setSharedSelection((prev) =>
                        checked
                          ? prev.filter((id) => id !== mid)
                          : [...prev, mid]
                      )
                    }
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-[11px] font-semibold transition-all ${
                      checked
                        ? "bg-slate-900 text-white"
                        : "bg-black/10 text-slate-800 hover:bg-black/20"
                    }`}
                  >
                    <span className="truncate">{member.name}</span>
                    {checked && <Check size={12} />}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center justify-end gap-1.5 pt-1 pr-3">
            <button
              type="button"
              onClick={() => setIsSharing(false)}
              className="px-2 py-1 rounded text-[11px] font-semibold bg-black/10 hover:bg-black/20 text-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveShare}
              className="px-2.5 py-1 rounded text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1"
            >
              <Check size={11} />
              <span>Save</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hover actions */}
          <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {isPrivate && isOwner && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openShare();
                }}
                className="p-1 rounded bg-black/10 hover:bg-black/20 text-slate-800"
                title="Share private note"
              >
                <Share2 size={12} />
              </button>
            )}
            {(!isPrivate || isOwner) && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(note);
                }}
                className="p-1 rounded bg-black/10 hover:bg-black/20 text-slate-800"
                title="Edit note"
              >
                <Pencil size={12} />
              </button>
            )}
            {isOwner && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(note._id);
                }}
                className="p-1 rounded bg-black/10 hover:bg-red-600 hover:text-white text-slate-800 transition-colors"
                title="Delete note"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>

          {/* Note content */}
          <p className="text-[14px] font-medium leading-relaxed whitespace-pre-wrap break-words pr-14">
            {note.content}
          </p>

          {/* Footer metadata */}
          <div className="mt-4 pt-2 border-t border-black/10 flex items-center justify-between text-[10px] font-semibold text-slate-700 pr-4">
            <span className="truncate max-w-[140px]">
              {isPrivate && !isOwner
                ? `Shared by ${note.authorId?.name || "Member"}`
                : isPrivate && sharedList.length > 0
                ? `Shared with ${sharedList.length}`
                : note.authorId?.name || (isOwner ? "You" : "Member")}
            </span>
            <span className="opacity-70 shrink-0">
              {note.createdAt
                ? new Date(note.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })
                : ""}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export default function NotesModal({
  isOpen,
  onClose,
  workspaceId,
  workspaceMembers = [],
  currentUserId,
}) {
  const {
    notes,
    isLoading,
    error,
    fetchNotes,
    createNote,
    updateNote,
    deleteNote,
    shareNote,
  } = useNoteStore();

  const [tab, setTab] = useState("public"); // "public" | "private"
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("ALL");

  // Add / Edit / View sticky note state
  const [showAdd, setShowAdd] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [viewingNote, setViewingNote] = useState(null);
  const [newContent, setNewContent] = useState("");
  const [newColor, setNewColor] = useState("yellow");
  const [groupMode, setGroupMode] = useState("existing"); // "existing" | "new"
  const [chosenGroup, setChosenGroup] = useState("General");
  const [newGroupInput, setNewGroupInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (isOpen && workspaceId) {
      fetchNotes(workspaceId);
    }
  }, [isOpen, workspaceId, fetchNotes]);

  // Reset search/filter/composer cleanly when switching tabs
  useEffect(() => {
    setSearchQuery("");
    setSelectedGroup("ALL");
    setShowAdd(false);
    setEditingNote(null);
    setViewingNote(null);
    setFormError("");
  }, [tab]);

  const tabNotes = useMemo(
    () => notes.filter((n) => n.visibility === tab),
    [notes, tab]
  );

  const publicCount = useMemo(
    () => notes.filter((n) => n.visibility === "public").length,
    [notes]
  );
  const privateCount = useMemo(
    () => notes.filter((n) => n.visibility === "private").length,
    [notes]
  );

  const groups = useMemo(() => {
    const set = new Set(["General"]);
    tabNotes.forEach((n) => {
      if (n.group && n.group.trim()) set.add(n.group.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tabNotes]);

  useEffect(() => {
    if (!groups.includes(chosenGroup)) {
      setChosenGroup(groups[0] || "General");
    }
  }, [groups, chosenGroup]);

  // Filter groups & notes by search query (searches group names and note text)
  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tabNotes.filter((note) => {
      const groupName = (note.group || "General").trim();
      if (selectedGroup !== "ALL" && groupName !== selectedGroup) return false;
      if (!q) return true;
      return (
        groupName.toLowerCase().includes(q) ||
        (note.content || "").toLowerCase().includes(q)
      );
    });
  }, [tabNotes, searchQuery, selectedGroup]);

  const groupedNotes = useMemo(() => {
    const map = new Map();
    filteredNotes.forEach((note) => {
      const g = (note.group || "General").trim();
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(note);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredNotes]);

  const matchingGroupsForChips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groups.filter((g) => !q || g.toLowerCase().includes(q));
  }, [groups, searchQuery]);

  if (!isOpen) return null;

  const openCreateComposer = () => {
    setEditingNote(null);
    setNewContent("");
    setNewColor("yellow");
    setGroupMode("existing");
    setChosenGroup(groups[0] || "General");
    setNewGroupInput("");
    setFormError("");
    setShowAdd(true);
  };

  const openEditComposer = (note) => {
    setViewingNote(null);
    setEditingNote(note);
    setNewContent(note.content || "");
    setNewColor(note.color || "yellow");
    setGroupMode("existing");
    setChosenGroup(note.group || "General");
    setNewGroupInput("");
    setFormError("");
    setShowAdd(false);
  };

  const closeComposer = () => {
    setShowAdd(false);
    setEditingNote(null);
    setNewContent("");
    setNewGroupInput("");
    setGroupMode("existing");
    setFormError("");
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    const trimmedContent = newContent.trim();
    if (!trimmedContent) {
      setFormError("Please write something on the sticky note");
      return;
    }

    const finalGroup =
      groupMode === "new"
        ? newGroupInput.trim() || "General"
        : chosenGroup || "General";

    setFormError("");
    setSubmitting(true);
    try {
      if (editingNote) {
        await updateNote(editingNote._id, {
          content: trimmedContent,
          color: newColor,
          group: finalGroup,
        });
      } else {
        await createNote({
          workspaceId,
          visibility: tab,
          group: finalGroup,
          content: trimmedContent,
          color: newColor,
        });
      }
      closeComposer();
    } catch (err) {
      setFormError(
        err.response?.data?.error ||
          (editingNote ? "Failed to update note" : "Failed to create note")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
      <div className="bg-slate-900/95 border border-slate-700 w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-amber-500/15 to-transparent shrink-0">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center tracking-tight">
              <StickyNote size={20} className="mr-2 text-amber-300" /> Sticky Notes
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Miro-style boards for your workspace — organize ideas into groups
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
        <div className="px-6 pt-3 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex space-x-2">
            <button
              onClick={() => setTab("public")}
              className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center space-x-2 ${
                tab === "public"
                  ? "border-amber-400 text-amber-300"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              <Globe size={14} />
              <span>Public ({publicCount})</span>
            </button>
            <button
              onClick={() => setTab("private")}
              className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center space-x-2 ${
                tab === "private"
                  ? "border-amber-400 text-amber-300"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              <Lock size={14} />
              <span>Private ({privateCount})</span>
            </button>
          </div>

          <button
            onClick={() => (showAdd || editingNote ? closeComposer() : openCreateComposer())}
            className="mb-2 inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-all shadow-lg shadow-amber-500/20"
          >
            <Plus size={15} />
            <span>{showAdd || editingNote ? "Close" : "Add"}</span>
          </button>
        </div>

        {/* Search + Group Filter Bar */}
        <div className="px-6 py-3 bg-slate-900/80 border-b border-slate-800/80 space-y-2.5 shrink-0">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${tab} groups or notes...`}
              className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-amber-400/50"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              onClick={() => setSelectedGroup("ALL")}
              className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 border transition-all ${
                selectedGroup === "ALL"
                  ? "bg-amber-400/20 border-amber-400/50 text-amber-200"
                  : "bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
            >
              All Groups
            </button>
            {matchingGroupsForChips.map((g) => (
              <button
                key={g}
                onClick={() => setSelectedGroup(g)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 border transition-all ${
                  selectedGroup === g
                    ? "bg-amber-400/20 border-amber-400/50 text-amber-200"
                    : "bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Miro Dotted Board Body */}
        <div
          className="flex-1 overflow-y-auto p-6 space-y-6"
          style={{
            backgroundColor: "#0f172a",
            backgroundImage:
              "radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          {(error || formError) && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
              {formError || error}
            </div>
          )}

          {/* Centered Large Sticky Note Viewer */}
          {viewingNote && !showAdd && !editingNote && (() => {
            const viewPalette = MIRO_COLORS[viewingNote.color] || MIRO_COLORS.yellow;
            const viewIsOwner =
              (viewingNote.authorId?._id || viewingNote.authorId)?.toString() ===
              currentUserId?.toString();
            const viewIsPrivate = viewingNote.visibility === "private";
            const canEditViewed = !viewIsPrivate || viewIsOwner;

            return (
              <div
                onClick={() => setViewingNote(null)}
                className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="p-6 w-full max-w-md space-y-4 relative flex flex-col justify-between min-h-[280px]"
                  style={{
                    backgroundColor: viewPalette.bg,
                    color: viewPalette.text,
                    borderRadius: "2px 2px 22px 2px",
                    boxShadow: "0 20px 45px rgba(0,0,0,0.55)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/10 text-slate-800">
                      {viewingNote.group || "General"} • {viewingNote.visibility}
                    </span>
                    <button
                      onClick={() => setViewingNote(null)}
                      className="p-1 rounded-lg bg-black/10 hover:bg-black/20 text-slate-800"
                      title="Close"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <p className="text-[16px] font-medium leading-relaxed whitespace-pre-wrap break-words flex-1 max-h-[50vh] overflow-y-auto pr-1">
                    {viewingNote.content}
                  </p>

                  <div className="pt-3 border-t border-black/10 flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-slate-700">
                      {viewIsPrivate && !viewIsOwner
                        ? `Shared by ${viewingNote.authorId?.name || "Member"}`
                        : viewingNote.authorId?.name || (viewIsOwner ? "You" : "Member")}
                    </div>
                    <div className="flex items-center gap-2">
                      {canEditViewed && (
                        <button
                          onClick={() => openEditComposer(viewingNote)}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5"
                        >
                          <Pencil size={12} />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        onClick={() => setViewingNote(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-black/10 hover:bg-black/20 text-slate-900"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Centered Large Sticky Note Composer (for both Create & Edit) */}
          {(showAdd || editingNote) && (
            <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
              <form
                onSubmit={handleSaveNote}
                className="p-6 w-full max-w-md space-y-4 relative"
                style={{
                  backgroundColor: MIRO_COLORS[newColor].bg,
                  color: MIRO_COLORS[newColor].text,
                  borderRadius: "2px 2px 22px 2px",
                  boxShadow: "0 20px 45px rgba(0,0,0,0.55)",
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    {COLOR_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setNewColor(key)}
                        className={`w-5 h-5 rounded-full border transition-transform ${
                          newColor === key
                            ? "border-slate-900 scale-125"
                            : "border-black/20 hover:scale-110"
                        }`}
                        style={{ backgroundColor: MIRO_COLORS[key].swatch }}
                        title={key}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/10 text-slate-800">
                    {editingNote ? `Edit • ${editingNote.visibility}` : tab}
                  </span>
                </div>

                {formError && (
                  <p className="text-xs font-semibold text-red-700 bg-red-500/15 px-3 py-1.5 rounded-lg">
                    {formError}
                  </p>
                )}

                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={6}
                  placeholder="Write your sticky note..."
                  className="w-full bg-transparent resize-none outline-none text-[16px] font-medium leading-relaxed placeholder:text-slate-600"
                  autoFocus
                />

                {/* Group selection: existing or create new */}
                <div className="space-y-2 pt-2 border-t border-black/10">
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setGroupMode("existing")}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        groupMode === "existing"
                          ? "bg-slate-900 text-white"
                          : "bg-black/10 text-slate-800 hover:bg-black/20"
                      }`}
                    >
                      Existing Group
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupMode("new")}
                      className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all ${
                        groupMode === "new"
                          ? "bg-slate-900 text-white"
                          : "bg-black/10 text-slate-800 hover:bg-black/20"
                      }`}
                    >
                      <FolderPlus size={12} />
                      <span>New Group</span>
                    </button>
                  </div>

                  {groupMode === "existing" ? (
                    <select
                      value={chosenGroup}
                      onChange={(e) => setChosenGroup(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white/60 border border-black/10 text-xs font-semibold text-slate-900 outline-none"
                    >
                      {groups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newGroupInput}
                      onChange={(e) => setNewGroupInput(e.target.value)}
                      placeholder="Enter new group name (e.g. Sprint Goals)"
                      className="w-full px-3 py-2 rounded-lg bg-white/70 border border-black/10 text-xs font-semibold text-slate-900 placeholder:text-slate-500 outline-none"
                    />
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeComposer}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-black/10 hover:bg-black/20 text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5"
                  >
                    {submitting ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Check size={13} />
                    )}
                    <span>{editingNote ? "Save Changes" : "Stick Note"}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Notes list */}
          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="animate-spin text-amber-300" size={32} />
            </div>
          ) : groupedNotes.length === 0 ? (
            <div className="text-center py-16 border-2 border-dashed border-slate-700/80 rounded-2xl bg-slate-900/40">
              <StickyNote size={40} className="mx-auto text-slate-600 mb-3" />
              <p className="text-slate-300 text-sm font-medium">
                {searchQuery
                  ? "No matching groups or notes found"
                  : `No ${tab} notes yet`}
              </p>
              <button
                onClick={openCreateComposer}
                className="mt-4 inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
              >
                <Plus size={14} />
                <span>Add your first {tab} note</span>
              </button>
            </div>
          ) : (
            groupedNotes.map(([groupName, groupItems]) => (
              <section key={groupName} className="space-y-3">
                <div className="flex items-center space-x-2">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-300">
                    {groupName}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-400">
                    {groupItems.length}
                  </span>
                  <div className="flex-1 h-px bg-slate-800" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groupItems.map((note) => (
                    <StickyCard
                      key={note._id}
                      note={note}
                      currentUserId={currentUserId}
                      workspaceMembers={workspaceMembers}
                      onView={setViewingNote}
                      onEdit={openEditComposer}
                      onDelete={deleteNote}
                      onShare={shareNote}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
