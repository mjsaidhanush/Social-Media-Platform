const express = require('express');
const router = express.Router();
const { User, Post, Comment, Like, Follow } = require('../models');
const { authMiddleware, JWT_SECRET } = require('../middleware/auth');
const jwt = require('jsonwebtoken');

// Helper to enrich post list with likes count, comments count, and whether current user has liked it.
const attachLikesAndStatus = async (posts, userId) => {
  const postList = [];
  for (let post of posts) {
    const postJson = post.toJSON();
    
    // Count likes
    postJson.likesCount = await Like.count({ where: { postId: post.id } });
    
    // Count comments
    postJson.commentsCount = await Comment.count({ where: { postId: post.id } });
    
    // Check if user liked
    if (userId) {
      const userLiked = await Like.findOne({ where: { postId: post.id, userId } });
      postJson.hasLiked = !!userLiked;
    } else {
      postJson.hasLiked = false;
    }
    postList.push(postJson);
  }
  return postList;
};

// Create a post
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { content, imageUrl } = req.body;

    if (!content || content.trim() === '') {
      return res.status(400).json({ error: 'Post content cannot be empty.' });
    }

    const post = await Post.create({
      content: content.trim(),
      imageUrl: imageUrl ? imageUrl.trim() : null,
      userId: req.user.id
    });

    const fullPost = await Post.findByPk(post.id, {
      include: [{ model: User, as: 'author', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }]
    });

    const postJson = fullPost.toJSON();
    postJson.likesCount = 0;
    postJson.commentsCount = 0;
    postJson.hasLiked = false;

    res.status(201).json({ post: postJson });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'An error occurred while creating the post.' });
  }
});

// Get global posts feed
router.get('/', async (req, res) => {
  try {
    let currentUserId = null;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.split(' ')[1]) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, JWT_SECRET);
        currentUserId = decoded.id;
      } catch (err) {
        // Ignore invalid token
      }
    }

    const posts = await Post.findAll({
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'author', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }]
    });

    const formattedPosts = await attachLikesAndStatus(posts, currentUserId);
    res.json({ posts: formattedPosts });
  } catch (error) {
    console.error('Get global posts error:', error);
    res.status(500).json({ error: 'An error occurred while fetching posts.' });
  }
});

// Get personalized feed (only users followed + user themselves)
router.get('/feed', authMiddleware, async (req, res) => {
  try {
    const currentUserId = req.user.id;

    // Find following user IDs
    const follows = await Follow.findAll({
      where: { followerId: currentUserId },
      attributes: ['followingId']
    });
    const followedIds = follows.map(f => f.followingId);
    // Include user's own posts in feed
    followedIds.push(currentUserId);

    const posts = await Post.findAll({
      where: {
        userId: followedIds
      },
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'author', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }]
    });

    const formattedPosts = await attachLikesAndStatus(posts, currentUserId);
    res.json({ posts: formattedPosts });
  } catch (error) {
    console.error('Get feed posts error:', error);
    res.status(500).json({ error: 'An error occurred while fetching feed.' });
  }
});

// Get posts written by specific user
router.get('/user/:username', async (req, res) => {
  try {
    const { username } = req.params;
    const user = await User.findOne({ where: { username: username.toLowerCase() } });
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    let currentUserId = null;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.split(' ')[1]) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, JWT_SECRET);
        currentUserId = decoded.id;
      } catch (err) {
        // Ignore invalid token
      }
    }

    const posts = await Post.findAll({
      where: { userId: user.id },
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'author', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }]
    });

    const formattedPosts = await attachLikesAndStatus(posts, currentUserId);
    res.json({ posts: formattedPosts });
  } catch (error) {
    console.error('Get user posts error:', error);
    res.status(500).json({ error: 'An error occurred while fetching posts.' });
  }
});

// Delete a post
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const post = await Post.findByPk(postId);

    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (post.userId !== req.user.id) {
      return res.status(403).json({ error: 'You are not authorized to delete this post.' });
    }

    await post.destroy();
    res.json({ message: 'Post deleted successfully.' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ error: 'An error occurred while deleting post.' });
  }
});

// Like a post
router.post('/:id/like', authMiddleware, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const currentUserId = req.user.id;

    const post = await Post.findByPk(postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const existingLike = await Like.findOne({
      where: { postId, userId: currentUserId }
    });

    if (existingLike) {
      return res.status(400).json({ error: 'You already liked this post.' });
    }

    await Like.create({ postId, userId: currentUserId });
    const count = await Like.count({ where: { postId } });

    res.json({ message: 'Post liked.', likesCount: count });
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ error: 'An error occurred while liking post.' });
  }
});

// Unlike a post
router.post('/:id/unlike', authMiddleware, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const currentUserId = req.user.id;

    const likeRecord = await Like.findOne({
      where: { postId, userId: currentUserId }
    });

    if (!likeRecord) {
      return res.status(400).json({ error: 'You have not liked this post.' });
    }

    await likeRecord.destroy();
    const count = await Like.count({ where: { postId } });

    res.json({ message: 'Post unliked.', likesCount: count });
  } catch (error) {
    console.error('Unlike post error:', error);
    res.status(500).json({ error: 'An error occurred while unliking post.' });
  }
});

// Get comments for a post
router.get('/:id/comments', async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const comments = await Comment.findAll({
      where: { postId },
      order: [['createdAt', 'ASC']],
      include: [{ model: User, as: 'author', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }]
    });

    res.json({ comments });
  } catch (error) {
    console.error('Get comments error:', error);
    res.status(500).json({ error: 'An error occurred while fetching comments.' });
  }
});

// Create a comment
router.post('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const { content } = req.body;

    if (!content || content.trim() === '') {
      return res.status(400).json({ error: 'Comment content cannot be empty.' });
    }

    const post = await Post.findByPk(postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const comment = await Comment.create({
      content: content.trim(),
      postId,
      userId: req.user.id
    });

    const fullComment = await Comment.findByPk(comment.id, {
      include: [{ model: User, as: 'author', attributes: ['id', 'username', 'displayName', 'avatarUrl'] }]
    });

    res.status(201).json({ comment: fullComment });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'An error occurred while adding comment.' });
  }
});

// Delete a comment
router.delete('/comments/:commentId', authMiddleware, async (req, res) => {
  try {
    const commentId = parseInt(req.params.commentId, 10);
    const comment = await Comment.findByPk(commentId, {
      include: [{ model: Post, as: 'post' }]
    });

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found.' });
    }

    // Auth check: comment author OR post author can delete comments
    if (comment.userId !== req.user.id && comment.post.userId !== req.user.id) {
      return res.status(403).json({ error: 'You are not authorized to delete this comment.' });
    }

    await comment.destroy();
    res.json({ message: 'Comment deleted successfully.' });
  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({ error: 'An error occurred while deleting comment.' });
  }
});

module.exports = router;
