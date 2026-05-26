const express = require('express');
const path = require('path');
const cors = require('cors');
const sequelize = require('./database');
const { User, Post, Comment, Like, Follow } = require('./models'); // imports models to ensure associations are registered

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const postRoutes = require('./routes/posts');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static assets from "public" directory
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);

// Fallback: serve index.html for all other routes to support SPA routing
app.get('*', (req, res) => {
  // If the request is for an API route but wasn't matched, send JSON 404
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Database Sync and Server Startup
const startServer = async () => {
  try {
    // Sync DB (creates tables if they do not exist)
    await sequelize.sync({ alter: true });
    console.log('Database synced successfully.');

    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to sync database and start server:', error);
    process.exit(1);
  }
};

startServer();
