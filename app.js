// State Management
let currentUser = null;
let currentFeedType = 'global'; // 'global' or 'feed' (followed users)
let currentFeedPosts = [];

// Init application
document.addEventListener('DOMContentLoaded', () => {
  // Setup click listeners for routing (SPA style)
  document.body.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (link && link.getAttribute('href') && !link.getAttribute('href').startsWith('http')) {
      e.preventDefault();
      navigateTo(link.getAttribute('href'));
    }
  });

  // Setup POPSTATE listener for browser back/forward buttons
  window.addEventListener('popstate', router);

  // Setup Event Listeners for Forms & Buttons
  setupEventListeners();

  // Run initial router check
  currentUser = api.auth.getCurrentUser();
  if (currentUser) {
    updateLayoutForAuthedUser();
  }
  router();
});

// Routing implementation
function navigateTo(url) {
  history.pushState(null, null, url);
  router();
}

function router() {
  const path = window.location.pathname;
  const isAuthed = api.auth.isAuthenticated();
  const authLayout = document.getElementById('auth-layout');
  const mainLayout = document.getElementById('main-layout');

  // Route Guards
  const publicPaths = ['/login', '/register'];
  if (!isAuthed && !publicPaths.includes(path)) {
    history.pushState(null, null, '/login');
    showLoginLayout();
    showCard('login-card');
    return;
  }

  if (isAuthed && publicPaths.includes(path)) {
    history.pushState(null, null, '/');
    showMainLayout();
    showView('feed-view');
    loadFeed();
    return;
  }

  // Switch layouts
  if (isAuthed) {
    showMainLayout();
  } else {
    showLoginLayout();
  }

  // Render view
  if (path === '/' || path === '/feed') {
    showView('feed-view');
    setActiveNav('nav-feed');
    loadFeed();
  } else if (path === '/explore') {
    showView('explore-view');
    setActiveNav('nav-explore');
    loadExploreUsers();
  } else if (path === '/profile') {
    // Redirect to self profile
    if (currentUser) {
      navigateTo(`/profile/${currentUser.username}`);
    } else {
      navigateTo('/login');
    }
  } else if (path.startsWith('/profile/')) {
    showView('profile-view');
    setActiveNav('nav-my-profile');
    const username = path.substring('/profile/'.length);
    loadProfile(username);
  } else if (path === '/login') {
    showCard('login-card');
  } else if (path === '/register') {
    showCard('register-card');
  } else {
    // 404 Fallback
    navigateTo('/');
  }
}

// UI Visibility Helpers
function showMainLayout() {
  document.getElementById('auth-layout').style.display = 'none';
  document.getElementById('main-layout').style.display = 'grid';
}

function showLoginLayout() {
  document.getElementById('main-layout').style.display = 'none';
  document.getElementById('auth-layout').style.display = 'flex';
}

function showCard(cardId) {
  document.getElementById('login-card').style.display = cardId === 'login-card' ? 'block' : 'none';
  document.getElementById('register-card').style.display = cardId === 'register-card' ? 'block' : 'none';
}

function showView(viewId) {
  const panes = document.querySelectorAll('.view-pane');
  panes.forEach(pane => {
    pane.style.display = pane.id === viewId ? 'block' : 'none';
  });
}

function setActiveNav(navId) {
  const items = document.querySelectorAll('.nav-item');
  items.forEach(item => {
    if (item.id === navId) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });
}

function updateLayoutForAuthedUser() {
  if (!currentUser) return;

  // Sidebar profile
  document.getElementById('sidebar-user-avatar').src = currentUser.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${currentUser.username}`;
  document.getElementById('sidebar-user-displayname').innerText = currentUser.displayName;
  document.getElementById('sidebar-user-username').innerText = `@${currentUser.username}`;

  // Mini profile widget
  document.getElementById('widget-user-avatar').src = currentUser.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${currentUser.username}`;
  document.getElementById('widget-user-displayname').innerText = currentUser.displayName;
  document.getElementById('widget-user-username').innerText = `@${currentUser.username}`;

  // Create post composer avatar
  document.getElementById('create-post-user-avatar').src = currentUser.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${currentUser.username}`;

  // Fetch who to follow recommendations
  loadSidebarSuggestions();
}

// Fetch and load global/following posts feed
async function loadFeed() {
  const postsContainer = document.getElementById('posts-container');
  postsContainer.innerHTML = '<div class="spinner"></div>';

  const feedToggleBtn = document.getElementById('btn-toggle-feed');
  if (currentFeedType === 'global') {
    feedToggleBtn.innerText = 'Showing Global Feed';
    feedToggleBtn.dataset.feedType = 'global';
  } else {
    feedToggleBtn.innerText = 'Showing Followed Feed';
    feedToggleBtn.dataset.feedType = 'feed';
  }

  try {
    let response;
    if (currentFeedType === 'global') {
      response = await api.posts.getGlobal();
    } else {
      response = await api.posts.getFeed();
    }
    currentFeedPosts = response.posts;
    renderPosts(postsContainer, currentFeedPosts);
  } catch (error) {
    console.error('Error fetching feed:', error);
    postsContainer.innerHTML = `
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
        </svg>
        <p>Could not fetch feed. Check your connection.</p>
      </div>`;
  }
}

// Fetch and load explore suggestions
async function loadExploreUsers() {
  const container = document.getElementById('explore-users-list');
  container.innerHTML = '<div class="spinner"></div>';

  try {
    const response = await api.users.getSuggestions();
    const suggestions = response.suggestions;

    if (suggestions.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="border: none;">
          <p>No new users to explore right now!</p>
        </div>`;
      return;
    }

    container.innerHTML = '';
    suggestions.forEach(user => {
      const el = document.createElement('div');
      el.className = 'suggestion-item';
      el.style.padding = '12px';
      el.style.borderRadius = '10px';
      el.style.background = 'rgba(255,255,255,0.02)';
      el.style.border = '1px solid var(--border-color)';
      el.innerHTML = `
        <div class="suggestion-user-info" onclick="navigateTo('/profile/${user.username}')">
          <img class="suggestion-avatar" src="${user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.username}`}" alt="Avatar">
          <div class="suggestion-names">
            <span class="suggestion-display-name">${user.displayName}</span>
            <span class="suggestion-username">@${user.username}</span>
            <span style="font-size: 0.78rem; color: var(--text-muted); margin-top: 3px; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;">${user.bio || 'No bio'}</span>
          </div>
        </div>
        <button class="btn btn-primary btn-sm btn-follow-action" data-user-id="${user.id}" data-action="follow">Follow</button>
      `;
      container.appendChild(el);
    });

    // Wire up buttons
    container.querySelectorAll('.btn-follow-action').forEach(btn => {
      btn.addEventListener('click', handleFollowClick);
    });

  } catch (error) {
    console.error('Explore load error:', error);
    container.innerHTML = '<p style="text-align: center; color: var(--accent-love);">Failed to load users.</p>';
  }
}

// Fetch and load sidebar recommendations
async function loadSidebarSuggestions() {
  const container = document.getElementById('sidebar-suggestions-list');
  container.innerHTML = '<div class="spinner" style="margin: 20px auto;"></div>';

  try {
    const response = await api.users.getSuggestions();
    const suggestions = response.suggestions.slice(0, 5); // display 5 maximum in sidebar

    if (suggestions.length === 0) {
      container.innerHTML = '<p style="font-size: 0.8rem; color: var(--text-dark); text-align: center;">No suggestions</p>';
      return;
    }

    container.innerHTML = '';
    suggestions.forEach(user => {
      const el = document.createElement('div');
      el.className = 'suggestion-item';
      el.innerHTML = `
        <div class="suggestion-user-info" onclick="navigateTo('/profile/${user.username}')">
          <img class="suggestion-avatar" src="${user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.username}`}" alt="Avatar">
          <div class="suggestion-names">
            <span class="suggestion-display-name">${user.displayName}</span>
            <span class="suggestion-username">@${user.username}</span>
          </div>
        </div>
        <button class="btn btn-primary btn-sm btn-follow-action" style="padding: 4px 10px; font-size: 0.75rem;" data-user-id="${user.id}" data-action="follow">Follow</button>
      `;
      container.appendChild(el);
    });

    // Wire up buttons
    container.querySelectorAll('.btn-follow-action').forEach(btn => {
      btn.addEventListener('click', handleFollowClick);
    });

  } catch (error) {
    console.error('Sidebar recommendations load error:', error);
    container.innerHTML = '<p style="font-size: 0.8rem; color: var(--text-dark);">Failed to load suggestions</p>';
  }
}

// Fetch and load user profile page
async function loadProfile(username) {
  const profilePostsContainer = document.getElementById('profile-posts-container');
  profilePostsContainer.innerHTML = '<div class="spinner"></div>';

  try {
    const response = await api.users.getProfile(username);
    const user = response.user;

    // Render profile details
    document.getElementById('profile-user-avatar').src = user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.username}`;
    document.getElementById('profile-user-displayname').innerText = user.displayName;
    document.getElementById('profile-user-username').innerText = `@${user.username}`;
    document.getElementById('profile-user-bio').innerText = user.bio || 'This user has not written a bio yet.';
    document.getElementById('profile-stat-followers').innerText = user.followersCount;
    document.getElementById('profile-stat-following').innerText = user.followingCount;

    // Render appropriate profile actions (Edit profile vs Follow/Unfollow)
    const actionContainer = document.getElementById('profile-action-btn-container');
    actionContainer.innerHTML = '';

    if (currentUser && currentUser.username === user.username) {
      actionContainer.innerHTML = `<button class="btn btn-secondary btn-sm" id="btn-open-edit-profile">Edit Profile</button>`;
      document.getElementById('btn-open-edit-profile').addEventListener('click', openEditProfileModal);
    } else {
      if (user.isFollowing) {
        actionContainer.innerHTML = `<button class="btn btn-secondary btn-sm btn-follow-action" data-user-id="${user.id}" data-action="unfollow">Unfollow</button>`;
      } else {
        actionContainer.innerHTML = `<button class="btn btn-primary btn-sm btn-follow-action" data-user-id="${user.id}" data-action="follow">Follow</button>`;
      }
      actionContainer.querySelector('.btn-follow-action').addEventListener('click', handleFollowClick);
    }

    // Fetch and render user posts
    const postsResponse = await api.posts.getUserPosts(username);
    renderPosts(profilePostsContainer, postsResponse.posts);

  } catch (error) {
    console.error('Error loading profile:', error);
    document.getElementById('profile-view').innerHTML = `
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
        </svg>
        <p>User profile could not be loaded.</p>
        <button class="btn btn-primary btn-sm" onclick="navigateTo('/')">Go back Home</button>
      </div>`;
  }
}

// Render dynamic lists of posts
function renderPosts(container, posts) {
  if (posts.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a.75.75 0 01-1.074-.765 7.99 7.99 0 001.268-2.6A9.065 9.065 0 013 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
        </svg>
        <h3>No posts yet</h3>
        <p>Create a post or follow others to see posts in your feed.</p>
      </div>`;
    return;
  }

  container.innerHTML = '';
  posts.forEach(post => {
    const card = document.createElement('div');
    card.className = 'post-card';
    card.id = `post-${post.id}`;

    // Options dropdown/button if owner
    const canDelete = currentUser && post.author.id === currentUser.id;
    const deleteButtonHtml = canDelete ? `
      <button class="post-options-btn btn-delete-post" data-post-id="${post.id}" title="Delete Post">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width: 18px; height: 18px;">
          <path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
        </svg>
      </button>` : '';

    const imageHtml = post.imageUrl ? `
      <div class="post-media">
        <img src="${post.imageUrl}" alt="Post media">
      </div>` : '';

    const likeClass = post.hasLiked ? 'liked' : '';

    card.innerHTML = `
      <div class="post-header">
        <div class="post-author-info" data-username="${post.author.username}">
          <img class="post-author-avatar" src="${post.author.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${post.author.username}`}" alt="Avatar">
          <div class="post-author-names">
            <span class="post-author-display-name">${post.author.displayName}</span>
            <span class="post-author-username">@${post.author.username}</span>
          </div>
        </div>
        <div class="post-meta">
          <span class="post-timestamp">${formatTimestamp(post.createdAt)}</span>
          ${deleteButtonHtml}
        </div>
      </div>
      <div class="post-body">
        ${post.content.replace(/\n/g, '<br>')}
      </div>
      ${imageHtml}
      <div class="post-actions">
        <button class="post-action-btn btn-like ${likeClass}" data-post-id="${post.id}" data-likes-count="${post.likesCount}">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
          <span class="likes-count-text">${post.likesCount}</span>
        </button>
        <button class="post-action-btn btn-toggle-comments" data-post-id="${post.id}">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 20.25c4.97 0 9-3.694 9-8.25s-4.03-8.25-9-8.25S3 7.444 3 12c0 2.104.859 4.023 2.273 5.48.432.447.74 1.04.586 1.641a4.483 4.483 0 01-.92 1.786c-.082.1-.11.233-.077.35a.396.396 0 00.373.284c1.17 0 2.285-.33 3.238-.902.58-.35 1.204-.377 1.83-.24 1.15.253 2.378.375 3.62.375z" />
          </svg>
          <span>${post.commentsCount}</span>
        </button>
      </div>
      
      <!-- Collapsible Comments Section -->
      <div class="post-comments-section" style="display: none;" id="comments-section-${post.id}">
        <div class="comments-list" id="comments-list-${post.id}"></div>
        <form class="comment-input-form" data-post-id="${post.id}">
          <input type="text" placeholder="Write a comment..." required>
          <button type="submit" class="btn btn-primary btn-sm" style="padding: 8px 16px; font-size: 0.85rem;">Reply</button>
        </form>
      </div>
    `;

    // Intercept profile clicks
    card.querySelectorAll('.post-author-info').forEach(info => {
      info.addEventListener('click', (e) => {
        const username = info.dataset.username;
        navigateTo(`/profile/${username}`);
      });
    });

    // Wire up delete button
    if (canDelete) {
      card.querySelector('.btn-delete-post').addEventListener('click', handleDeletePost);
    }

    // Wire up Like action
    card.querySelector('.btn-like').addEventListener('click', handleLikeClick);

    // Wire up Comments toggle
    card.querySelector('.btn-toggle-comments').addEventListener('click', handleCommentsToggle);

    // Wire up Comment submit form
    card.querySelector('.comment-input-form').addEventListener('submit', handleCommentSubmit);

    container.appendChild(card);
  });
}

// Handler: Delete post
async function handleDeletePost(e) {
  const btn = e.currentTarget;
  const postId = btn.dataset.postId;
  if (!confirm('Are you sure you want to delete this post?')) return;

  try {
    await api.posts.delete(postId);
    // Remove element from DOM
    const postEl = document.getElementById(`post-${postId}`);
    if (postEl) {
      postEl.style.transform = 'scale(0.9)';
      postEl.style.opacity = '0';
      setTimeout(() => {
        postEl.remove();
        // If profile or feed empty, reload
        if (window.location.pathname.startsWith('/profile/')) {
          const pathParts = window.location.pathname.split('/');
          loadProfile(pathParts[pathParts.length - 1]);
        }
      }, 300);
    }
  } catch (error) {
    alert(error.message);
  }
}

// Handler: Like/Unlike Post (with Optimistic Updates)
async function handleLikeClick(e) {
  const btn = e.currentTarget;
  const postId = btn.dataset.postId;
  const isLiked = btn.classList.contains('liked');
  const countSpan = btn.querySelector('.likes-count-text');
  let currentLikes = parseInt(btn.dataset.likesCount, 10);

  // Optimistic UI updates
  if (isLiked) {
    btn.classList.remove('liked');
    currentLikes = Math.max(0, currentLikes - 1);
    countSpan.innerText = currentLikes;
    btn.dataset.likesCount = currentLikes;
    try {
      await api.posts.unlike(postId);
    } catch (err) {
      // Revert if request fails
      btn.classList.add('liked');
      currentLikes += 1;
      countSpan.innerText = currentLikes;
      btn.dataset.likesCount = currentLikes;
      alert(err.message);
    }
  } else {
    btn.classList.add('liked');
    currentLikes += 1;
    countSpan.innerText = currentLikes;
    btn.dataset.likesCount = currentLikes;
    try {
      await api.posts.like(postId);
    } catch (err) {
      // Revert if request fails
      btn.classList.remove('liked');
      currentLikes = Math.max(0, currentLikes - 1);
      countSpan.innerText = currentLikes;
      btn.dataset.likesCount = currentLikes;
      alert(err.message);
    }
  }
}

// Handler: Show/Hide comments section and load comments
async function handleCommentsToggle(e) {
  const btn = e.currentTarget;
  const postId = btn.dataset.postId;
  const section = document.getElementById(`comments-section-${postId}`);
  const isHidden = section.style.display === 'none';

  if (isHidden) {
    section.style.display = 'flex';
    loadComments(postId);
  } else {
    section.style.display = 'none';
  }
}

async function loadComments(postId) {
  const list = document.getElementById(`comments-list-${postId}`);
  list.innerHTML = '<div class="spinner" style="margin: 10px auto; width: 20px; height: 20px;"></div>';

  try {
    const response = await api.posts.getComments(postId);
    const comments = response.comments;

    if (comments.length === 0) {
      list.innerHTML = '<p style="font-size: 0.8rem; color: var(--text-dark); padding: 8px 12px;">No comments yet. Write one below!</p>';
      return;
    }

    list.innerHTML = '';
    comments.forEach(comment => {
      const commentEl = document.createElement('div');
      commentEl.className = 'comment-item';
      commentEl.id = `comment-${comment.id}`;

      // Can delete comment: if owner or post author
      const isCommentOwner = currentUser && comment.author.id === currentUser.id;
      const deleteHtml = isCommentOwner ? `
        <button class="comment-delete-btn" data-comment-id="${comment.id}" data-post-id="${postId}" title="Delete comment">✕</button>
      ` : '';

      commentEl.innerHTML = `
        <img class="comment-avatar" src="${comment.author.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${comment.author.username}`}" alt="Avatar">
        <div class="comment-content-container">
          <div>
            <span class="comment-author-name" onclick="navigateTo('/profile/${comment.author.username}')" style="cursor:pointer;">${comment.author.displayName}</span>
            <span class="comment-text">${comment.content}</span>
          </div>
          <div class="comment-meta">
            <span class="comment-date">${formatTimestamp(comment.createdAt)}</span>
            ${deleteHtml}
          </div>
        </div>
      `;

      if (isCommentOwner) {
        commentEl.querySelector('.comment-delete-btn').addEventListener('click', handleDeleteComment);
      }

      list.appendChild(commentEl);
    });
  } catch (error) {
    list.innerHTML = '<p style="font-size: 0.8rem; color: var(--accent-love);">Failed to load comments</p>';
  }
}

// Handler: Delete comment
async function handleDeleteComment(e) {
  const btn = e.target;
  const commentId = btn.dataset.commentId;
  const postId = btn.dataset.postId;

  if (!confirm('Are you sure you want to delete this comment?')) return;

  try {
    await api.posts.deleteComment(commentId);
    // Remove element
    const commentEl = document.getElementById(`comment-${commentId}`);
    if (commentEl) commentEl.remove();

    // Update comment counter in post actions
    const postCard = document.getElementById(`post-${postId}`);
    if (postCard) {
      const toggleCommentsBtn = postCard.querySelector('.btn-toggle-comments');
      const countSpan = toggleCommentsBtn.querySelector('span');
      let count = parseInt(countSpan.innerText, 10);
      countSpan.innerText = Math.max(0, count - 1);
    }
  } catch (error) {
    alert(error.message);
  }
}

// Handler: Submit Comment
async function handleCommentSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const postId = form.dataset.postId;
  const input = form.querySelector('input');
  const content = input.value;

  if (!content.trim()) return;

  try {
    await api.posts.addComment(postId, content);
    input.value = '';
    // Reload comments
    await loadComments(postId);
    // Update comment counter
    const postCard = document.getElementById(`post-${postId}`);
    if (postCard) {
      const toggleCommentsBtn = postCard.querySelector('.btn-toggle-comments');
      const countSpan = toggleCommentsBtn.querySelector('span');
      let count = parseInt(countSpan.innerText, 10);
      countSpan.innerText = count + 1;
    }
  } catch (error) {
    alert(error.message);
  }
}

// Handler: Follow/Unfollow User click (Optimistic Updates)
async function handleFollowClick(e) {
  const btn = e.currentTarget;
  const userId = btn.dataset.userId;
  const action = btn.dataset.action; // 'follow' or 'unfollow'

  const originalText = btn.innerText;
  const originalAction = action;

  // Toggle Optimistically
  if (action === 'follow') {
    btn.innerText = 'Unfollow';
    btn.dataset.action = 'unfollow';
    btn.className = 'btn btn-secondary btn-sm btn-follow-action';
    try {
      await api.users.follow(userId);
      // Reload recommendation listings and profile stats
      loadSidebarSuggestions();
      if (window.location.pathname.startsWith('/profile/')) {
        const pathParts = window.location.pathname.split('/');
        loadProfile(pathParts[pathParts.length - 1]);
      }
    } catch (err) {
      // Revert if error
      btn.innerText = originalText;
      btn.dataset.action = originalAction;
      btn.className = 'btn btn-primary btn-sm btn-follow-action';
      alert(err.message);
    }
  } else {
    btn.innerText = 'Follow';
    btn.dataset.action = 'follow';
    btn.className = 'btn btn-primary btn-sm btn-follow-action';
    try {
      await api.users.unfollow(userId);
      // Reload recommendation listings and profile stats
      loadSidebarSuggestions();
      if (window.location.pathname.startsWith('/profile/')) {
        const pathParts = window.location.pathname.split('/');
        loadProfile(pathParts[pathParts.length - 1]);
      }
    } catch (err) {
      // Revert if error
      btn.innerText = originalText;
      btn.dataset.action = originalAction;
      btn.className = 'btn btn-secondary btn-sm btn-follow-action';
      alert(err.message);
    }
  }
}

// Edit Profile Modal operations
function openEditProfileModal() {
  const modal = document.getElementById('edit-profile-modal');
  modal.style.display = 'flex';
  
  // Populate form with current user values
  document.getElementById('edit-displayname').value = currentUser.displayName;
  document.getElementById('edit-bio').value = currentUser.bio || '';
  document.getElementById('edit-avatarurl').value = currentUser.avatarUrl || '';
  
  document.getElementById('edit-profile-error').style.display = 'none';
}

function closeEditProfileModal() {
  document.getElementById('edit-profile-modal').style.display = 'none';
}

// Event Listeners setup
function setupEventListeners() {
  // Navigation tabs
  document.getElementById('nav-feed').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/');
  });
  document.getElementById('nav-explore').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/explore');
  });
  document.getElementById('nav-my-profile').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/profile');
  });
  document.getElementById('widget-profile-trigger').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/profile');
  });

  // Toggle feed type (Global vs Followed)
  document.getElementById('btn-toggle-feed').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (currentFeedType === 'global') {
      currentFeedType = 'feed';
    } else {
      currentFeedType = 'global';
    }
    loadFeed();
  });

  // Logout actions
  document.getElementById('sidebar-logout').addEventListener('click', () => {
    api.auth.logout();
    currentUser = null;
    navigateTo('/login');
  });

  // Card toggling inside login page
  document.getElementById('go-to-register').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/register');
  });
  document.getElementById('go-to-login').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('/login');
  });

  // Login form submission
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorDiv = document.getElementById('login-error');
    errorDiv.style.display = 'none';

    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;

    try {
      const data = await api.auth.login(username, password);
      currentUser = data.user;
      updateLayoutForAuthedUser();
      navigateTo('/');
    } catch (error) {
      errorDiv.innerText = error.message;
      errorDiv.style.display = 'block';
    }
  });

  // Register form submission
  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorDiv = document.getElementById('register-error');
    errorDiv.style.display = 'none';

    const username = document.getElementById('register-username').value;
    const email = document.getElementById('register-email').value;
    const displayName = document.getElementById('register-displayname').value;
    const password = document.getElementById('register-password').value;

    try {
      const data = await api.auth.register(username, email, password, displayName);
      currentUser = data.user;
      updateLayoutForAuthedUser();
      navigateTo('/');
    } catch (error) {
      errorDiv.innerText = error.message;
      errorDiv.style.display = 'block';
    }
  });

  // Toggle image input in creator box
  document.getElementById('btn-toggle-image-input').addEventListener('click', () => {
    const wrap = document.getElementById('image-url-input-wrap');
    if (wrap.style.display === 'none') {
      wrap.style.display = 'flex';
      document.getElementById('post-image-url').focus();
    } else {
      wrap.style.display = 'none';
      document.getElementById('post-image-url').value = '';
      hideImagePreview();
    }
  });

  // Image preview helper on URL change
  document.getElementById('post-image-url').addEventListener('input', (e) => {
    const url = e.target.value;
    const previewBox = document.getElementById('image-url-preview-box');
    const previewImg = document.getElementById('image-preview');

    if (url.trim() && (url.startsWith('http://') || url.startsWith('https://'))) {
      previewImg.src = url;
      previewBox.style.display = 'block';
    } else {
      hideImagePreview();
    }
  });

  // Remove preview image button
  document.getElementById('btn-remove-preview-image').addEventListener('click', () => {
    hideImagePreview();
    document.getElementById('post-image-url').value = '';
  });

  // Submit new post
  document.getElementById('btn-submit-post').addEventListener('click', async () => {
    const textarea = document.getElementById('post-content-textarea');
    const imageUrlInput = document.getElementById('post-image-url');
    const content = textarea.value;
    const imageUrl = imageUrlInput.value;

    if (!content.trim()) {
      alert('Post content cannot be empty!');
      return;
    }

    try {
      const response = await api.posts.create(content, imageUrl);
      
      // Clear form
      textarea.value = '';
      imageUrlInput.value = '';
      hideImagePreview();
      document.getElementById('image-url-input-wrap').style.display = 'none';

      // Reload or prepend post
      if (currentFeedType === 'global' || window.location.pathname === '/' || window.location.pathname === '/feed') {
        currentFeedPosts.unshift(response.post);
        renderPosts(document.getElementById('posts-container'), currentFeedPosts);
      } else if (window.location.pathname.startsWith('/profile/')) {
        const pathParts = window.location.pathname.split('/');
        loadProfile(pathParts[pathParts.length - 1]);
      }
    } catch (error) {
      alert(error.message);
    }
  });

  // Edit Profile form submission
  document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorDiv = document.getElementById('edit-profile-error');
    errorDiv.style.display = 'none';

    const displayName = document.getElementById('edit-displayname').value;
    const bio = document.getElementById('edit-bio').value;
    const avatarUrl = document.getElementById('edit-avatarurl').value;

    try {
      const data = await api.users.updateProfile({ displayName, bio, avatarUrl });
      currentUser = data.user;
      
      // Update UI displays
      updateLayoutForAuthedUser();
      closeEditProfileModal();

      // Reload profile view
      loadProfile(currentUser.username);
    } catch (error) {
      errorDiv.innerText = error.message;
      errorDiv.style.display = 'block';
    }
  });

  // Modal cancellations
  document.getElementById('btn-close-modal').addEventListener('click', closeEditProfileModal);
  document.getElementById('btn-cancel-modal').addEventListener('click', closeEditProfileModal);
}

function hideImagePreview() {
  const previewBox = document.getElementById('image-url-preview-box');
  const previewImg = document.getElementById('image-preview');
  previewBox.style.display = 'none';
  previewImg.src = '';
}

// Timestamp Formatter
function formatTimestamp(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now - date;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHr / 24);

  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
