
// ============ LOCAL LAUNCHER SUPPORT ============

// Store for registered launchers and pending launches
const registeredLaunchers = new Map(); // launcherId -> { userId, clientId, platform, lastSeen }
const pendingLaunches = new Map();     // launcherId -> [{ launchId, data, timestamp }]

// Register a local launcher
app.post('/api/launcher/register', authenticateToken, (req, res) => {
  const { clientId, platform } = req.body;
  const launcherId = `${req.user.id}-${Date.now()}`;

  registeredLaunchers.set(launcherId, {
    userId: req.user.id,
    username: req.user.username,
    clientId,
    platform,
    lastSeen: Date.now()
  });

  pendingLaunches.set(launcherId, []);

  console.log(`Local launcher registered: ${launcherId} for user ${req.user.username}`);
  res.json({ success: true, launcherId });
});

// Get pending launches for a launcher
app.get('/api/launcher/pending', authenticateToken, (req, res) => {
  const { launcherId } = req.query;

  if (!launcherId || !registeredLaunchers.has(launcherId)) {
    return res.json({ launches: [] });
  }

  // Update last seen
  const launcher = registeredLaunchers.get(launcherId);
  launcher.lastSeen = Date.now();

  // Get and clear pending launches
  const launches = pendingLaunches.get(launcherId) || [];
  pendingLaunches.set(launcherId, []);

  res.json({ launches });
});

// Acknowledge a launch completion
app.post('/api/launcher/ack', authenticateToken, (req, res) => {
  const { launchId, sessionId, status } = req.body;
  console.log(`Launch acknowledged: ${launchId} -> ${status}`);
  res.json({ success: true });
});

// Queue a launch for local execution
app.post('/api/launch/local', authenticateToken, async (req, res) => {
  const { id } = req.body;

  try {
    // Find the item (cookie or session)
    let item = await db.get('SELECT * FROM cookies WHERE id = ? AND user_id = ?', [id, req.user.id]);
    let type = 'cookie';

    if (!item) {
      item = await db.get('SELECT * FROM sessions WHERE id = ? AND user_id = ?', [id, req.user.id]);
      type = 'session';
    }

    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const websiteName = item.website_name;
    const websiteUrl = type === 'cookie' ? item.website_url : item.url;
    const cookies = JSON.parse(item.cookies_json);

    // Find launcher for this user
    let targetLauncherId = null;
    for (const [lid, launcher] of registeredLaunchers) {
      if (launcher.userId === req.user.id && (Date.now() - launcher.lastSeen) < 30000) {
        targetLauncherId = lid;
        break;
      }
    }

    if (!targetLauncherId) {
      return res.status(400).json({
        error: 'No local launcher connected',
        message: 'Please run the Neo Local Launcher on your machine first'
      });
    }

    // Queue the launch
    const launchId = `launch-${Date.now()}`;
    const launchData = {
      launchId,
      id,
      websiteName,
      websiteUrl,
      cookies,
      timestamp: Date.now()
    };

    const queue = pendingLaunches.get(targetLauncherId) || [];
    queue.push(launchData);
    pendingLaunches.set(targetLauncherId, queue);

    // Update last used
    if (type === 'cookie') {
      await db.run('UPDATE cookies SET last_used = datetime("now") WHERE id = ?', [id]);
    } else {
      await db.run('UPDATE sessions SET last_used = datetime("now") WHERE id = ?', [id]);
    }

    console.log(`Launch queued: ${websiteName} for user ${req.user.username}`);
    res.json({
      success: true,
      launchId,
      message: `Launch queued for ${websiteName}. Browser will open on your local machine.`
    });
  } catch (error) {
    console.error('Launch queue error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Check if user has a connected launcher
app.get('/api/launcher/status', authenticateToken, (req, res) => {
  let connected = false;
  let launcherInfo = null;

  for (const [lid, launcher] of registeredLaunchers) {
    if (launcher.userId === req.user.id && (Date.now() - launcher.lastSeen) < 30000) {
      connected = true;
      launcherInfo = {
        platform: launcher.platform,
        clientId: launcher.clientId,
        lastSeen: launcher.lastSeen
      };
      break;
    }
  }

  res.json({ connected, launcher: launcherInfo });
});

// Clean up old launchers periodically
setInterval(() => {
  const timeout = 60000; // 1 minute
  for (const [lid, launcher] of registeredLaunchers) {
    if (Date.now() - launcher.lastSeen > timeout) {
      registeredLaunchers.delete(lid);
      pendingLaunches.delete(lid);
      console.log(`Launcher expired: ${lid}`);
    }
  }
}, 30000);

