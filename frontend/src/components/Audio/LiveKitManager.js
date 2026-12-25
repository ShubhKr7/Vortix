"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { Room, RoomEvent, VideoPresets, Track } from "livekit-client";
import useAuthStore from "@/store/authStore";
import usePresenceStore from "@/store/presenceStore";
import api from "@/lib/api";

export default function LiveKitManager({ workspaceId, muted, cameraEnabled, layout }) {
  const { user, token } = useAuthStore();
  const { users, setVideo } = usePresenceStore();
  const [room, setRoom] = useState(null);
  const audioRefs = useRef({});
  const videoRefs = useRef({});
  const localVideoRef = useRef(null);
  const mutedRef = useRef(muted);
  const cameraEnabledRef = useRef(cameraEnabled);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    cameraEnabledRef.current = cameraEnabled;
  }, [cameraEnabled]);

  const userId = user?.id || user?._id;

  const getRoomId = (x, y) => {
    if (!layout || !layout.rooms) return 'open-space';
    const foundRoom = layout.rooms.find(r =>
      x >= r.x && x <= r.x + r.width &&
      y >= r.y && y <= r.y + r.height
    );
    return foundRoom ? foundRoom.id : 'open-space';
  };

  const cleanupVideoElement = useCallback((identity, isLocal = false) => {
    if (isLocal) {
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
        localVideoRef.current.remove();
        localVideoRef.current = null;
      }
    } else {
      const existing = videoRefs.current[identity];
      if (existing) {
        existing.srcObject = null;
        existing.remove();
        delete videoRefs.current[identity];
      }
    }
    setVideo(identity, null);
  }, [setVideo]);

  const attachVideoTrack = useCallback((track, identity, isLocal = false) => {
    if (!track || !identity) return;

    // Clean up any previous element for this participant
    if (isLocal) {
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
        localVideoRef.current.remove();
        localVideoRef.current = null;
      }
    } else if (videoRefs.current[identity]) {
      videoRefs.current[identity].srcObject = null;
      videoRefs.current[identity].remove();
      delete videoRefs.current[identity];
    }

    const element = track.attach();
    element.autoplay = true;
    element.playsInline = true;
    element.muted = true; // Audio is handled separately via proximity audio track
    element.style.position = 'fixed';
    element.style.left = '-9999px';
    element.style.top = '-9999px';
    element.style.width = '320px';
    element.style.height = '240px';
    element.style.pointerEvents = 'none';
    element.style.opacity = '0.01';

    document.body.appendChild(element);

    if (isLocal) {
      localVideoRef.current = element;
    } else {
      videoRefs.current[identity] = element;
    }

    const notifyReady = () => {
      if (element.videoWidth > 0 && element.videoHeight > 0) {
        setVideo(identity, element);
      }
    };

    element.addEventListener('loadeddata', notifyReady);
    element.addEventListener('playing', notifyReady);
    element.addEventListener('resize', notifyReady);

    const playPromise = element.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(notifyReady).catch(() => {});
    }

    // In case frames are already available
    notifyReady();
  }, [setVideo]);

  // Handle camera toggle after room is connected
  useEffect(() => {
    if (!room || !room.localParticipant || !userId) return;
    let cancelled = false;

    const syncCamera = async () => {
      try {
        if (cameraEnabled) {
          await room.localParticipant.setCameraEnabled(true);
          if (cancelled) return;

          const videoPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
          const videoTrack = videoPub?.track || videoPub?.videoTrack;
          if (videoTrack) {
            attachVideoTrack(videoTrack, userId, true);
          }
        } else {
          await room.localParticipant.setCameraEnabled(false);
          if (cancelled) return;
          cleanupVideoElement(userId, true);
        }
      } catch (err) {
        console.error("Camera toggle failed:", err);
      }
    };

    syncCamera();

    return () => {
      cancelled = true;
    };
  }, [cameraEnabled, room, userId, attachVideoTrack, cleanupVideoElement]);

  // Connect to LiveKit room
  useEffect(() => {
    if (!workspaceId || !token || !userId) return;
    let activeRoom = null;
    let isUnmounted = false;

    const connectToRoom = async () => {
      try {
        const { data } = await api.get(`/workspaces/${workspaceId}/token`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (isUnmounted) return;

        const liveKitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL || 'ws://localhost:7880';

        // adaptiveStream MUST be false because video elements are drawn onto a Konva <canvas>
        // rather than displayed visibly in the DOM. dynacast: false ensures instant delivery
        // to every member in the office without pause/resume lag.
        activeRoom = new Room({
          adaptiveStream: false,
          dynacast: false,
          videoCaptureDefaults: {
            resolution: VideoPresets.h720.resolution,
          },
          publishDefaults: {
            simulcast: false,
            videoEncoding: {
              maxBitrate: 2_000_000,
              maxFramerate: 30,
            },
          },
        });

        activeRoom.on(RoomEvent.TrackPublished, (publication) => {
          if (publication.kind === Track.Kind.Video && !publication.isSubscribed) {
            publication.setSubscribed(true);
          }
        });

        activeRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
          if (track.kind === Track.Kind.Audio) {
            const element = track.attach();
            element.autoplay = true;
            audioRefs.current[participant.identity] = element;
            document.body.appendChild(element);
          } else if (track.kind === Track.Kind.Video) {
            attachVideoTrack(track, participant.identity, false);
          }
        });

        activeRoom.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
          if (track.kind === Track.Kind.Audio) {
            track.detach();
            const element = audioRefs.current[participant.identity];
            if (element) {
              element.remove();
              delete audioRefs.current[participant.identity];
            }
          } else if (track.kind === Track.Kind.Video) {
            track.detach().forEach((el) => el.remove());
            cleanupVideoElement(participant.identity, false);
          }
        });

        activeRoom.on(RoomEvent.TrackMuted, (publication, participant) => {
          if (publication.kind === Track.Kind.Video) {
            const isLocal = participant.identity === userId;
            setVideo(participant.identity, null);
            if (!isLocal && videoRefs.current[participant.identity]) {
              // Keep element ready or clean up; clearing from store switches back to initials
            }
          }
        });

        activeRoom.on(RoomEvent.TrackUnmuted, (publication, participant) => {
          if (publication.kind === Track.Kind.Video) {
            const isLocal = participant.identity === userId;
            const track = publication.track || publication.videoTrack;
            if (track) {
              attachVideoTrack(track, participant.identity, isLocal);
            }
          }
        });

        activeRoom.on(RoomEvent.LocalTrackPublished, (publication) => {
          if (publication.kind === Track.Kind.Video && publication.track) {
            attachVideoTrack(publication.track, userId, true);
          }
        });

        activeRoom.on(RoomEvent.LocalTrackUnpublished, (publication) => {
          if (publication.kind === Track.Kind.Video) {
            cleanupVideoElement(userId, true);
          }
        });

        activeRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
          const audioEl = audioRefs.current[participant.identity];
          if (audioEl) {
            audioEl.remove();
            delete audioRefs.current[participant.identity];
          }
          cleanupVideoElement(participant.identity, false);
        });

        await activeRoom.connect(liveKitUrl, data.token, {
          autoSubscribe: true,
        });

        if (isUnmounted) {
          activeRoom.disconnect();
          return;
        }

        // Ensure all already-published remote video tracks are subscribed & attached
        activeRoom.remoteParticipants.forEach((participant) => {
          const videoPub = participant.getTrackPublication(Track.Source.Camera);
          if (videoPub) {
            if (!videoPub.isSubscribed) {
              videoPub.setSubscribed(true);
            } else if (videoPub.track && !videoPub.isMuted) {
              attachVideoTrack(videoPub.track, participant.identity, false);
            }
          }
        });

        setRoom(activeRoom);

        // Publish local audio and initial camera state
        await activeRoom.localParticipant.setMicrophoneEnabled(!mutedRef.current);
        if (cameraEnabledRef.current) {
          await activeRoom.localParticipant.setCameraEnabled(true);
          const videoPub = activeRoom.localParticipant.getTrackPublication(Track.Source.Camera);
          const videoTrack = videoPub?.track || videoPub?.videoTrack;
          if (videoTrack) {
            attachVideoTrack(videoTrack, userId, true);
          }
        }
      } catch (err) {
        console.warn("LiveKit connection skipped (Server offline?):", err.message);
      }
    };

    connectToRoom();

    return () => {
      isUnmounted = true;
      if (activeRoom) {
        activeRoom.disconnect();
      }
      setRoom(null);
      Object.values(audioRefs.current).forEach((el) => el.remove());
      audioRefs.current = {};
      Object.keys(videoRefs.current).forEach((id) => {
        videoRefs.current[id].srcObject = null;
        videoRefs.current[id].remove();
        setVideo(id, null);
      });
      videoRefs.current = {};
      cleanupVideoElement(userId, true);
    };
  }, [workspaceId, token, userId, attachVideoTrack, cleanupVideoElement, setVideo]);

  useEffect(() => {
    if (room && room.localParticipant) {
      room.localParticipant.setMicrophoneEnabled(!muted);
    }
  }, [muted, room]);

  // Proximity Logic (audio only; video is always visible to every member in the office)
  useEffect(() => {
    if (!room || !userId) return;

    const interval = setInterval(() => {
      const myPos = users[userId];

      room.remoteParticipants.forEach((participant) => {
        // Always ensure video stays subscribed regardless of position/proximity
        const videoPub = participant.getTrackPublication(Track.Source.Camera);
        if (videoPub && !videoPub.isSubscribed) {
          videoPub.setSubscribed(true);
        }

        if (!myPos) return;
        const otherPos = users[participant.identity];
        if (!otherPos) return;

        const distance = Math.sqrt(
          Math.pow(myPos.x - otherPos.x, 2) + Math.pow(myPos.y - otherPos.y, 2)
        );

        const threshold = 150;
        const myRoomId = getRoomId(myPos.x, myPos.y);
        const otherRoomId = getRoomId(otherPos.x, otherPos.y);

        const audioPub = participant.getTrackPublication(Track.Source.Microphone);

        if (distance < threshold && myRoomId === otherRoomId) {
          if (audioPub && !audioPub.isSubscribed) audioPub.setSubscribed(true);

          const element = audioRefs.current[participant.identity];
          if (element) {
            element.volume = Math.max(0, 1 - (distance / threshold));
          }
        } else {
          if (audioPub && audioPub.isSubscribed) audioPub.setSubscribed(false);
        }
      });
    }, 500);

    return () => clearInterval(interval);
  }, [room, users, userId]);

  return null;
}
