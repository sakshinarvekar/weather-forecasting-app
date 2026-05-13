const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  favorites: {
    type: [String],
    default: []
  }
}, {
  timestamps: true  // adds createdAt and updatedAt
});

module.exports = mongoose.model('User', UserSchema);
