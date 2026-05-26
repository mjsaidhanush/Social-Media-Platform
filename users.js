const express = require('express');
const router = express.Router();
const { User, Follow } = require('../models');
const { authMiddleware, JWT_SECRET } = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');

// Get user profile by username
router.get('/profile/:username', async (req, res) => {
  try {
    const { username } = req.params;
    const profile = await User.findOne({
      where: { username: username.toLowerCase() },
      attributes: { exclude: ['passwordHash', 'email'] },
      include: [
        { model: User, as: 'followers', attributes: ['id', 'username', 'displayName', 'avatarUrl'] },
        { model: User, as: 'following', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }
      ]
    });

    if (!profile) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Determine if requester is following this user
    let isFollowing = false;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.split(' ')[1]) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, JWT_SECRET);
        isFollowing = profile.followers.some(f => f.id === decoded.id);
      } catch (err) {
        // Ignore invalid token, treat as guest
      }
    }

    res.json({
      user: {
        id: profile.id,
        username: profile.username,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        bio: profile.bio,
        followersCount: profile.followers.length,
        followingCount: profile.following.length,
        isFollowing
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'An error occurred while fetching profile.' });
  }
});

// Update profile
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { displayName, bio, avatarUrl } = req.body;
    const user = await User.findByPk(req.user.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (displayName !== undefined && displayName.trim() !== '') {
      user.displayName = displayName.trim();
    }
    if (bio !== undefined) {
      user.bio = bio.trim();
    }
    if (avatarUrl !== undefined) {
      user.avatarUrl = avatarUrl.trim();
    }

    await user.save();

    res.json({
      message: 'Profile updated successfully.',
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        bio: user.bio,
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'An error occurred while updating profile.' });
  }
});

// Follow a user
router.post('/:userId/follow', authMiddleware, async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.userId, 10);
    const currentUserId = req.user.id;

    if (targetUserId === currentUserId) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const targetUser = await User.findByPk(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ error: 'User to follow not found.' });
    }

    // Check if already followed
    const existingFollow = await Follow.findOne({
      where: {
        followerId: currentUserId,
        followingId: targetUserId
      }
    });

    if (existingFollow) {
      return res.status(400).json({ error: 'You are already following this user.' });
    }

    await Follow.create({
      followerId: currentUserId,
      followingId: targetUserId
    });

    res.json({ message: `Successfully followed ${targetUser.displayName}.` });
  } catch (error) {
    console.error('Follow user error:', error);
    res.status(500).json({ error: 'An error occurred while trying to follow.' });
  }
});

// Unfollow a user
router.post('/:userId/unfollow', authMiddleware, async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.userId, 10);
    const currentUserId = req.user.id;

    const followRecord = await Follow.findOne({
      where: {
        followerId: currentUserId,
        followingId: targetUserId
      }
    });

    if (!followRecord) {
      return res.status(400).json({ error: 'You are not following this user.' });
    }

    await followRecord.destroy();

    res.json({ message: 'Successfully unfollowed user.' });
  } catch (error) {
    console.error('Unfollow user error:', error);
    res.status(500).json({ error: 'An error occurred while trying to unfollow.' });
  }
});

// Get users suggestions (Who to follow)
router.get('/suggestions', authMiddleware, async (req, res) => {
  try {
    const currentUserId = req.user.id;

    // Get list of followed user ids
    const following = await Follow.findAll({
      where: { followerId: currentUserId },
      attributes: ['followingId']
    });
    const followedIds = following.map(f => f.followingId);
    followedIds.push(currentUserId); // exclude self

    // Find users not in followedIds
    const suggestions = await User.findAll({
      where: {
        id: {
          [Op.notIn]: followedIds
        }
      },
      attributes: ['id', 'username', 'displayName', 'avatarUrl', 'bio'],
      limit: 10
    });

    res.json({ suggestions });
  } catch (error) {
    console.error('Get suggestions error:', error);
    res.status(500).json({ error: 'An error occurred while fetching users list.' });
  }
});

module.exports = router;
