const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { AccessToken } = require('livekit-server-sdk');
const Meeting = require('../models/Meeting');
const Workspace = require('../models/Workspace');

const router = express.Router();

const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(401).json({ error: 'Unauthorized' });
    req.userId = decoded.userId;
    req.userName = decoded.name;
    next();
  });
};

const isMember = (workspace, userId) =>
  workspace.members.some((m) => (m._id || m).toString() === userId.toString());

const isInvitedOrHost = (meeting, userId) => {
  const uid = userId.toString();
  if ((meeting.hostId._id || meeting.hostId).toString() === uid) return true;
  return meeting.invitedUserIds.some((u) => (u._id || u).toString() === uid);
};

// Emit meeting update signal only to clients in the workspace;
// clients re-fetch via the privacy-filtered GET endpoint so private
// meeting details are never leaked to non-invited users over sockets.
const notifyWorkspaceMeetings = (req, workspaceId, event = 'meetings_updated') => {
  if (req.io && workspaceId) {
    req.io.to(workspaceId.toString()).emit(event, { workspaceId: workspaceId.toString() });
  }
};

// Get all active meetings visible to the current user in a workspace
router.get('/workspace/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });
    if (!isMember(workspace, req.userId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const meetings = await Meeting.find({
      workspaceId,
      status: 'active',
      $or: [
        { hostId: req.userId },
        { invitedUserIds: req.userId },
      ],
    })
      .populate('hostId', 'name email')
      .populate('invitedUserIds', 'name email')
      .sort({ createdAt: -1 });

    res.json(meetings);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Create a new private meeting
router.post('/', authenticate, async (req, res) => {
  try {
    const { workspaceId, title, invitedUserIds = [] } = req.body;
    const trimmedTitle = typeof title === 'string' ? title.trim() : '';

    if (!workspaceId) return res.status(400).json({ error: 'workspaceId is required' });
    if (!trimmedTitle) return res.status(400).json({ error: 'Meeting title is required' });

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });
    if (!isMember(workspace, req.userId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const memberSet = new Set(workspace.members.map((m) => m.toString()));
    const validInvites = Array.isArray(invitedUserIds)
      ? invitedUserIds.map((id) => id.toString()).filter((id) => memberSet.has(id))
      : [];

    // Host is always included in invitedUserIds
    const uniqueInvites = Array.from(new Set([req.userId.toString(), ...validInvites]));
    const livekitRoomName = `meeting-${workspaceId}-${crypto.randomBytes(6).toString('hex')}`;

    const meeting = await Meeting.create({
      workspaceId,
      title: trimmedTitle,
      hostId: req.userId,
      invitedUserIds: uniqueInvites,
      livekitRoomName,
      status: 'active',
    });

    const populated = await Meeting.findById(meeting._id)
      .populate('hostId', 'name email')
      .populate('invitedUserIds', 'name email');

    notifyWorkspaceMeetings(req, workspaceId, 'meetings_updated');
    res.status(201).json(populated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Invite additional employee(s) to a meeting (host only)
router.post('/:meetingId/invite', authenticate, async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { userIds = [] } = req.body;

    const meeting = await Meeting.findById(meetingId);
    if (!meeting || meeting.status !== 'active') {
      return res.status(404).json({ error: 'Active meeting not found' });
    }
    if (!isInvitedOrHost(meeting, req.userId)) {
      return res.status(403).json({ error: 'Only meeting participants can invite members' });
    }

    const workspace = await Workspace.findById(meeting.workspaceId);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    const memberSet = new Set(workspace.members.map((m) => m.toString()));
    const toAdd = Array.isArray(userIds)
      ? userIds.map((id) => id.toString()).filter((id) => memberSet.has(id))
      : [];

    const existingSet = new Set(meeting.invitedUserIds.map((id) => id.toString()));
    toAdd.forEach((id) => existingSet.add(id));
    meeting.invitedUserIds = Array.from(existingSet);
    await meeting.save();

    const populated = await Meeting.findById(meeting._id)
      .populate('hostId', 'name email')
      .populate('invitedUserIds', 'name email');

    notifyWorkspaceMeetings(req, meeting.workspaceId, 'meetings_updated');
    res.json(populated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// End a meeting (host only)
router.post('/:meetingId/end', authenticate, async (req, res) => {
  try {
    const { meetingId } = req.params;
    const meeting = await Meeting.findById(meetingId);
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

    if (meeting.hostId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Only the meeting host can end this meeting' });
    }

    meeting.status = 'ended';
    await meeting.save();

    if (req.io) {
      req.io.to(meeting.workspaceId.toString()).emit('meeting_ended', {
        meetingId: meeting._id.toString(),
        workspaceId: meeting.workspaceId.toString(),
        endedBy: req.userName || 'Someone',
        title: meeting.title,
      });
    }

    res.json({ success: true, meetingId: meeting._id });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get LiveKit token for a private meeting (strictly host or invited only)
router.get('/:meetingId/token', authenticate, async (req, res) => {
  try {
    const { meetingId } = req.params;
    const meeting = await Meeting.findById(meetingId);
    if (!meeting || meeting.status !== 'active') {
      return res.status(404).json({ error: 'Active meeting not found' });
    }

    if (!isInvitedOrHost(meeting, req.userId)) {
      return res.status(403).json({ error: 'You are not invited to this private meeting' });
    }

    const at = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity: req.userId.toString(),
        name: req.userName,
      }
    );

    at.addGrant({
      roomJoin: true,
      room: meeting.livekitRoomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    res.json({
      token: await at.toJwt(),
      roomName: meeting.livekitRoomName,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
