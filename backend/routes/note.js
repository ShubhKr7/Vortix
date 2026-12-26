const express = require('express');
const jwt = require('jsonwebtoken');
const Note = require('../models/Note');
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

const ALLOWED_COLORS = ['yellow', 'pink', 'blue', 'green', 'purple', 'orange'];

const notifyPublicNotes = (req, workspaceId) => {
  if (req.io && workspaceId) {
    req.io.to(workspaceId.toString()).emit('notes_updated', {
      workspaceId: workspaceId.toString(),
    });
  }
};

// Get all visible notes (public notes in workspace + caller's own private notes)
router.get('/workspace/:workspaceId', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });
    if (!isMember(workspace, req.userId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const notes = await Note.find({
      workspaceId,
      $or: [
        { visibility: 'public' },
        { visibility: 'private', authorId: req.userId },
        { visibility: 'private', sharedWith: req.userId },
      ],
    })
      .populate('authorId', 'name email')
      .populate('sharedWith', 'name email')
      .sort({ createdAt: -1 });

    res.json(notes);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Create a new sticky note
router.post('/', authenticate, async (req, res) => {
  try {
    const { workspaceId, visibility, group, content, color } = req.body;
    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    const trimmedGroup = typeof group === 'string' && group.trim() ? group.trim() : 'General';
    const noteVisibility = visibility === 'public' ? 'public' : 'private';
    const noteColor = ALLOWED_COLORS.includes(color) ? color : 'yellow';

    if (!workspaceId) return res.status(400).json({ error: 'workspaceId is required' });
    if (!trimmedContent) return res.status(400).json({ error: 'Note content is required' });

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });
    if (!isMember(workspace, req.userId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const note = await Note.create({
      workspaceId,
      authorId: req.userId,
      visibility: noteVisibility,
      group: trimmedGroup,
      content: trimmedContent,
      color: noteColor,
    });

    const populated = await Note.findById(note._id).populate('authorId', 'name email');

    if (noteVisibility === 'public') {
      notifyPublicNotes(req, workspaceId);
    }

    res.status(201).json(populated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Update a sticky note
router.put('/:noteId', authenticate, async (req, res) => {
  try {
    const { noteId } = req.params;
    const { group, content, color } = req.body;

    const note = await Note.findById(noteId);
    if (!note) return res.status(404).json({ error: 'Note not found' });

    const workspace = await Workspace.findById(note.workspaceId);
    if (!workspace || !isMember(workspace, req.userId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const isOwner = note.authorId.toString() === req.userId.toString();
    if (note.visibility === 'private' && !isOwner) {
      return res.status(403).json({ error: 'You cannot edit someone else\'s private note' });
    }

    if (typeof content === 'string') {
      const trimmed = content.trim();
      if (!trimmed) return res.status(400).json({ error: 'Note content cannot be empty' });
      note.content = trimmed;
    }
    if (typeof group === 'string' && group.trim()) {
      note.group = group.trim();
    }
    if (ALLOWED_COLORS.includes(color)) {
      note.color = color;
    }

    await note.save();
    const populated = await Note.findById(note._id)
      .populate('authorId', 'name email')
      .populate('sharedWith', 'name email');

    if (note.visibility === 'public') {
      notifyPublicNotes(req, note.workspaceId);
    }

    res.json(populated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Share a private note with specific workspace employee(s) (owner only)
router.post('/:noteId/share', authenticate, async (req, res) => {
  try {
    const { noteId } = req.params;
    const { userIds = [] } = req.body;

    const note = await Note.findById(noteId);
    if (!note) return res.status(404).json({ error: 'Note not found' });

    if (note.authorId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Only the note author can share this note' });
    }
    if (note.visibility !== 'private') {
      return res.status(400).json({ error: 'Only private notes need sharing' });
    }

    const workspace = await Workspace.findById(note.workspaceId);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    const memberSet = new Set(workspace.members.map((m) => m.toString()));
    const validIds = Array.isArray(userIds)
      ? Array.from(
          new Set(
            userIds
              .map((id) => id.toString())
              .filter((id) => memberSet.has(id) && id !== req.userId.toString())
          )
        )
      : [];

    note.sharedWith = validIds;
    await note.save();

    const populated = await Note.findById(note._id)
      .populate('authorId', 'name email')
      .populate('sharedWith', 'name email');

    notifyPublicNotes(req, note.workspaceId);
    res.json(populated);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Delete a sticky note (owner only)
router.delete('/:noteId', authenticate, async (req, res) => {
  try {
    const { noteId } = req.params;
    const note = await Note.findById(noteId);
    if (!note) return res.status(404).json({ error: 'Note not found' });

    if (note.authorId.toString() !== req.userId.toString()) {
      return res.status(403).json({ error: 'Only the note author can delete this note' });
    }

    const { workspaceId, visibility } = note;
    await Note.findByIdAndDelete(noteId);

    if (visibility === 'public') {
      notifyPublicNotes(req, workspaceId);
    }

    res.json({ success: true, noteId });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
