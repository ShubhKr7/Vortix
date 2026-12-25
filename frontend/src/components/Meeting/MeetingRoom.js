"use client";
import React, { useEffect, useState, useRef, useCallback } from "react";
import { Room, RoomEvent, Track, VideoPresets } from "livekit-client";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  PhoneOff,
  Users,
  Lock,
  UserPlus,
  Check,
  Loader2,
  X,
} from "lucide-react";
import api from "@/lib/api";
import useAuthStore from "@/store/authStore";
import useMeetingStore from "@/store/meetingStore";

function MediaVideo({ track, muted = false, className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    track.attach(el);
    el.play?.().catch(() => {});
    return () => {
      track.detach(el);
    };
  }, [track]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={className}
    />
  );
}

function MediaAudio({ track }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    track.attach(el);
    el.play?.().catch(() => {});
    return () => {
      track.detach(el);
    };
  }, [track]);

  return <audio ref={ref} autoPlay />;
}

export default function MeetingRoom({ meeting, workspaceMembers = [] }) {
  const { user, token } = useAuthStore();
  const { leaveMeeting, endMeeting, inviteToMeeting } = useMeetingStore();
  const userId = (user?.id || user?._id)?.toString();
  const isHost =
    (meeting.hostId?._id || meeting.hostId)?.toString() === userId;

  const roomRef = useRef(null);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState("");
  const [mediaWarning, setMediaWarning] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [screenShares, setScreenShares] = useState([]);
  const [audioTracks, setAudioTracks] = useState([]);
  const [pinnedScreenKey, setPinnedScreenKey] = useState(null);

  const [showInvite, setShowInvite] = useState(false);
  const [inviteSelection, setInviteSelection] = useState([]);
  const [inviting, setInviting] = useState(false);

  const syncState = useCallback((room) => {
    if (!room) return;

    const allParticipants = [
      room.localParticipant,
      ...Array.from(room.remoteParticipants.values()),
    ];

    const nextParticipants = allParticipants.map((p) => {
      const camPub = p.getTrackPublication(Track.Source.Camera);
      const micPub = p.getTrackPublication(Track.Source.Microphone);
      const isLocal = p === room.localParticipant;
      return {
        identity: p.identity,
        name: p.name || (isLocal ? user?.name : "Participant"),
        isLocal,
        cameraTrack: camPub && !camPub.isMuted ? camPub.track : null,
        micMuted: !micPub || micPub.isMuted,
      };
    });

    const nextScreens = [];
    allParticipants.forEach((p) => {
      const screenPub = p.getTrackPublication(Track.Source.ScreenShare);
      const isLocal = p === room.localParticipant;
      if (screenPub && screenPub.track && !screenPub.isMuted) {
        nextScreens.push({
          key: `${p.identity}-${screenPub.trackSid || "screen"}`,
          identity: p.identity,
          name: p.name || (isLocal ? user?.name : "Participant"),
          isLocal,
          track: screenPub.track,
        });
      }
    });

    const nextAudio = [];
    room.remoteParticipants.forEach((p) => {
      const micPub = p.getTrackPublication(Track.Source.Microphone);
      if (micPub && micPub.track && !micPub.isMuted) {
        nextAudio.push({
          key: `${p.identity}-mic-${micPub.trackSid || "a"}`,
          track: micPub.track,
        });
      }
      const screenAudioPub = p.getTrackPublication(Track.Source.ScreenShareAudio);
      if (screenAudioPub && screenAudioPub.track && !screenAudioPub.isMuted) {
        nextAudio.push({
          key: `${p.identity}-sa-${screenAudioPub.trackSid || "sa"}`,
          track: screenAudioPub.track,
        });
      }
    });

    setParticipants(nextParticipants);
    setScreenShares(nextScreens);
    setAudioTracks(nextAudio);

    const localScreenPub = room.localParticipant.getTrackPublication(
      Track.Source.ScreenShare
    );
    setScreenOn(Boolean(localScreenPub && localScreenPub.track && !localScreenPub.isMuted));
  }, [user?.name]);

  useEffect(() => {
    let activeRoom = null;
    let cancelled = false;

    const connect = async () => {
      try {
        const { data } = await api.get(`/meetings/${meeting._id}/token`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;

        const liveKitUrl =
          process.env.NEXT_PUBLIC_LIVEKIT_URL || "ws://localhost:7880";

        activeRoom = new Room({
          adaptiveStream: false,
          dynacast: false,
          videoCaptureDefaults: {
            resolution: VideoPresets.h1080.resolution,
          },
          publishDefaults: {
            simulcast: false,
            videoEncoding: {
              maxBitrate: 2_500_000,
              maxFramerate: 30,
            },
            screenShareEncoding: {
              maxBitrate: 4_000_000,
              maxFramerate: 30,
            },
          },
        });

        roomRef.current = activeRoom;

        const refresh = () => syncState(activeRoom);

        activeRoom.on(RoomEvent.ParticipantConnected, refresh);
        activeRoom.on(RoomEvent.ParticipantDisconnected, refresh);
        activeRoom.on(RoomEvent.TrackPublished, (pub) => {
          if (!pub.isSubscribed) pub.setSubscribed(true);
          refresh();
        });
        activeRoom.on(RoomEvent.TrackUnpublished, refresh);
        activeRoom.on(RoomEvent.TrackSubscribed, refresh);
        activeRoom.on(RoomEvent.TrackUnsubscribed, refresh);
        activeRoom.on(RoomEvent.TrackMuted, refresh);
        activeRoom.on(RoomEvent.TrackUnmuted, refresh);
        activeRoom.on(RoomEvent.LocalTrackPublished, refresh);
        activeRoom.on(RoomEvent.LocalTrackUnpublished, refresh);
        activeRoom.on(RoomEvent.Disconnected, refresh);

        await activeRoom.connect(liveKitUrl, data.token, {
          autoSubscribe: true,
        });

        if (cancelled) {
          activeRoom.disconnect();
          return;
        }

        const deniedDevices = [];
        try {
          await activeRoom.localParticipant.setMicrophoneEnabled(true);
        } catch (micErr) {
          console.warn("Microphone unavailable or denied:", micErr.message);
          setMicOn(false);
          deniedDevices.push("microphone");
        }

        try {
          await activeRoom.localParticipant.setCameraEnabled(true);
        } catch (camErr) {
          console.warn("Camera unavailable or denied:", camErr.message);
          setCamOn(false);
          deniedDevices.push("camera");
        }

        if (deniedDevices.length > 0) {
          setMediaWarning(
            `Could not access ${deniedDevices.join(" and ")}. You can still attend and share your screen.`
          );
        }

        setConnecting(false);
        syncState(activeRoom);
      } catch (err) {
        if (cancelled) return;
        setConnecting(false);
        setError(
          err.response?.data?.error ||
            err.message ||
            "Could not connect to meeting"
        );
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (activeRoom) {
        activeRoom.disconnect();
      }
      roomRef.current = null;
    };
  }, [meeting._id, token, syncState]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !micOn;
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
      if (next) setMediaWarning("");
      syncState(room);
    } catch (err) {
      setMicOn(false);
      setMediaWarning("Microphone permission denied or device unavailable.");
    }
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !camOn;
      await room.localParticipant.setCameraEnabled(next);
      setCamOn(next);
      if (next) setMediaWarning("");
      syncState(room);
    } catch (err) {
      setCamOn(false);
      setMediaWarning("Camera permission denied or device unavailable.");
    }
  };

  const toggleScreenShare = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !screenOn;
      await room.localParticipant.setScreenShareEnabled(next, {
        audio: true,
      });
      setScreenOn(next);
      syncState(room);
    } catch (err) {
      // User cancelled browser screen picker or permission denied
      console.warn("Screen share cancelled/failed:", err.message);
      syncState(room);
    }
  };

  const handleLeave = () => {
    if (roomRef.current) {
      roomRef.current.disconnect();
    }
    leaveMeeting();
  };

  const handleEndForAll = async () => {
    try {
      await endMeeting(meeting._id);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to end meeting");
    }
  };

  const invitedIds = (meeting.invitedUserIds || []).map((u) =>
    (u._id || u).toString()
  );
  const uninvitedMembers = workspaceMembers.filter(
    (m) => !invitedIds.includes((m._id || m.id).toString())
  );

  const handleInviteSubmit = async () => {
    if (inviteSelection.length === 0) return;
    setInviting(true);
    try {
      await inviteToMeeting(meeting._id, inviteSelection);
      setInviteSelection([]);
      setShowInvite(false);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to invite members");
    } finally {
      setInviting(false);
    }
  };

  const activeScreen =
    screenShares.find((s) => s.key === pinnedScreenKey) ||
    screenShares[screenShares.length - 1] ||
    null;

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950 flex flex-col text-white">
      {/* Hidden remote audio tracks */}
      {audioTracks.map((a) => (
        <MediaAudio key={a.key} track={a.track} />
      ))}

      {/* Top Bar */}
      <header className="h-16 px-6 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <div className="min-w-0">
            <h2 className="font-bold text-sm sm:text-base truncate">
              {meeting.title}
            </h2>
            <p className="text-[11px] text-slate-400 flex items-center space-x-2">
              <span className="inline-flex items-center text-emerald-400">
                <Lock size={10} className="mr-1" /> Private • Invited only
              </span>
              <span>•</span>
              <span className="inline-flex items-center">
                <Users size={11} className="mr-1" /> {participants.length} in call
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 relative">
          <button
            onClick={() => setShowInvite(!showInvite)}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center space-x-1.5 border border-slate-700"
          >
            <UserPlus size={14} className="text-indigo-400" />
            <span>Invite</span>
          </button>

          {showInvite && (
            <div className="absolute right-0 top-12 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-4 z-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Invite Employees
                </span>
                <button
                  onClick={() => setShowInvite(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={14} />
                </button>
              </div>
              {uninvitedMembers.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Everyone in the workspace is already invited.
                </p>
              ) : (
                <>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {uninvitedMembers.map((m) => {
                      const mid = (m._id || m.id).toString();
                      const selected = inviteSelection.includes(mid);
                      return (
                        <button
                          key={mid}
                          type="button"
                          onClick={() =>
                            setInviteSelection((prev) =>
                              selected
                                ? prev.filter((id) => id !== mid)
                                : [...prev, mid]
                            )
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs ${
                            selected
                              ? "bg-indigo-600/20 border border-indigo-500/40 text-white"
                              : "bg-slate-800/60 border border-transparent text-slate-300"
                          }`}
                        >
                          <span className="truncate">{m.name}</span>
                          {selected && <Check size={13} className="text-indigo-400" />}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    disabled={inviting || inviteSelection.length === 0}
                    onClick={handleInviteSubmit}
                    className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold"
                  >
                    {inviting ? "Inviting..." : `Invite (${inviteSelection.length})`}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Stage */}
      <main className={`flex-1 overflow-hidden flex flex-col ${activeScreen ? "p-2 gap-2" : "p-4 gap-4"}`}>
        {mediaWarning && !connecting && !error && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between shrink-0">
            <span>{mediaWarning}</span>
            <button
              onClick={() => setMediaWarning("")}
              className="text-amber-300 hover:text-white ml-4"
            >
              <X size={14} />
            </button>
          </div>
        )}
        {connecting ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="animate-spin text-indigo-400" size={40} />
            <p className="text-sm text-slate-400">Joining private meeting...</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-4">
            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm max-w-md text-center">
              {error}
            </div>
            <button
              onClick={handleLeave}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
            >
              Back to Office
            </button>
          </div>
        ) : activeScreen ? (
          /* Screen-share spotlight layout (Zoom / Google Meet style) */
          <div className="flex-1 flex flex-col lg:flex-row gap-2 min-h-0 min-w-0">
            <div className="flex-1 flex flex-col gap-2 min-w-0 min-h-0">
              <div className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-200 text-xs flex items-center space-x-2 shrink-0">
                <MonitorUp size={13} className="text-indigo-400 shrink-0" />
                <span>Tip: Set your browser zoom to minimum for the best experience while screen sharing.</span>
              </div>
              <div className="relative flex-1 w-full h-full bg-black rounded-xl overflow-hidden border border-slate-800 min-h-0">
                <MediaVideo
                  track={activeScreen.track}
                  muted={activeScreen.isLocal}
                  className="absolute inset-0 w-full h-full object-contain bg-black"
                />
                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-slate-900/80 border border-white/10 text-xs font-medium flex items-center space-x-2">
                  <MonitorUp size={13} className="text-emerald-400" />
                  <span>
                    {activeScreen.isLocal
                      ? "You are sharing your screen"
                      : `${activeScreen.name} is sharing their screen`}
                  </span>
                </div>
              </div>

              {/* Switcher if multiple people are sharing screens */}
              {screenShares.length > 1 && (
                <div className="flex items-center space-x-2 overflow-x-auto pb-1 shrink-0">
                  {screenShares.map((s) => (
                    <button
                      key={s.key}
                      onClick={() => setPinnedScreenKey(s.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 border transition-all ${
                        activeScreen.key === s.key
                          ? "bg-indigo-600/30 border-indigo-500 text-white"
                          : "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {s.isLocal ? "Your screen" : `${s.name}'s screen`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Compact participant strip so screen share gets maximum space */}
            <div className="flex lg:flex-col gap-2 overflow-auto lg:w-44 shrink-0">
              {participants.map((p) => (
                <div
                  key={p.identity}
                  className="relative aspect-video w-36 lg:w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0"
                >
                  {p.cameraTrack ? (
                    <MediaVideo
                      track={p.cameraTrack}
                      muted={p.isLocal}
                      className={`w-full h-full object-cover ${p.isLocal ? "scale-x-[-1]" : ""}`}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-800">
                      <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-lg">
                        {p.name?.charAt(0).toUpperCase()}
                      </div>
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md bg-slate-950/75 text-[11px] font-medium truncate">
                      {p.isLocal ? `${p.name} (You)` : p.name}
                    </span>
                    {p.micMuted && (
                      <span className="p-1 rounded-md bg-red-600/80">
                        <MicOff size={10} />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Standard Zoom-style participant grid */
          <div
            className={`flex-1 grid gap-4 min-h-0 ${
              participants.length <= 1
                ? "grid-cols-1 max-w-4xl mx-auto w-full"
                : participants.length === 2
                ? "grid-cols-1 md:grid-cols-2"
                : participants.length <= 4
                ? "grid-cols-2"
                : "grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {participants.map((p) => (
              <div
                key={p.identity}
                className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center min-h-[180px]"
              >
                {p.cameraTrack ? (
                  <MediaVideo
                    track={p.cameraTrack}
                    muted={p.isLocal}
                    className={`w-full h-full object-cover ${p.isLocal ? "scale-x-[-1]" : ""}`}
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-indigo-600 to-blue-700 flex items-center justify-center font-bold text-3xl shadow-xl">
                    {p.name?.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                  <span className="px-3 py-1 rounded-lg bg-slate-950/75 text-xs font-semibold truncate">
                    {p.isLocal ? `${p.name} (You)` : p.name}
                  </span>
                  {p.micMuted && (
                    <span className="p-1.5 rounded-lg bg-red-600/85">
                      <MicOff size={12} />
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Bottom Controls */}
      <footer className="h-20 px-6 border-t border-slate-800 bg-slate-900/95 flex items-center justify-center space-x-3 shrink-0">
        <button
          onClick={toggleMic}
          className={`flex items-center space-x-2 px-4 py-3 rounded-2xl text-xs font-bold transition-all ${
            micOn
              ? "bg-slate-800 hover:bg-slate-700 text-white"
              : "bg-red-600 hover:bg-red-500 text-white"
          }`}
        >
          {micOn ? <Mic size={16} /> : <MicOff size={16} />}
          <span className="hidden sm:inline">{micOn ? "Mute" : "Unmute"}</span>
        </button>

        <button
          onClick={toggleCam}
          className={`flex items-center space-x-2 px-4 py-3 rounded-2xl text-xs font-bold transition-all ${
            camOn
              ? "bg-slate-800 hover:bg-slate-700 text-white"
              : "bg-red-600 hover:bg-red-500 text-white"
          }`}
        >
          {camOn ? <Video size={16} /> : <VideoOff size={16} />}
          <span className="hidden sm:inline">{camOn ? "Stop Video" : "Start Video"}</span>
        </button>

        <button
          onClick={toggleScreenShare}
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl text-xs font-bold transition-all ${
            screenOn
              ? "bg-emerald-600 hover:bg-emerald-500 text-white"
              : "bg-indigo-600 hover:bg-indigo-500 text-white"
          }`}
        >
          {screenOn ? <MonitorOff size={16} /> : <MonitorUp size={16} />}
          <span>{screenOn ? "Stop Sharing" : "Share Screen"}</span>
        </button>

        <button
          onClick={handleLeave}
          className="flex items-center space-x-2 px-5 py-3 rounded-2xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold transition-all"
        >
          <PhoneOff size={16} />
          <span>Leave</span>
        </button>

        {isHost && (
          <button
            onClick={handleEndForAll}
            className="flex items-center space-x-2 px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-all"
          >
            <span>End for All</span>
          </button>
        )}
      </footer>
    </div>
  );
}
