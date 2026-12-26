const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  workspaceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Workspace',
    required: true,
    index: true,
  },
  authorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  visibility: {
    type: String,
    enum: ['public', 'private'],
    default: 'private',
    required: true,
    index: true,
  },
  group: {
    type: String,
    default: 'General',
    trim: true,
  },
  content: {
    type: String,
    required: true,
    trim: true,
  },
  color: {
    type: String,
    enum: ['yellow', 'pink', 'blue', 'green', 'purple', 'orange'],
    default: 'yellow',
  },
  sharedWith: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
}, { timestamps: true });

module.exports = mongoose.model('Note', noteSchema);
