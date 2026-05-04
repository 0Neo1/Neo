/**
 * Neo Session Launcher - Background Service Worker
 * Handles cookie injection and tab management
 */

// Listen for messages from content script or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'launchSession') {
    launchSession(message.data)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep channel open for async response
  }

  if (message.action === 'checkExtension') {
    sendResponse({ installed: true, version: chrome.runtime.getManifest().version });
    return true;
  }
});

// Listen for external messages (from Neo web pages)
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  console.log('External message received:', message, 'from:', sender.origin);

  if (message.action === 'launchSession') {
    launchSession(message.data)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.action === 'checkExtension') {
    sendResponse({ installed: true, version: chrome.runtime.getManifest().version });
    return true;
  }
});

/**
 * Launch a session by setting cookies and opening a new tab
 */
async function launchSession(data) {
  const { websiteName, websiteUrl, cookies } = data;

  console.log(`Launching session: ${websiteName}`);
  console.log(`URL: ${websiteUrl}`);
  console.log(`Cookies: ${cookies.length}`);

  try {
    // Parse the URL to get domain
    const url = new URL(websiteUrl);
    const domain = url.hostname;

    // Set all cookies first
    for (const cookie of cookies) {
      const cookieDetails = {
        url: websiteUrl,
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain || domain,
        path: cookie.path || '/',
        secure: cookie.secure || websiteUrl.startsWith('https'),
        httpOnly: cookie.httpOnly || false,
        sameSite: cookie.sameSite || 'lax'
      };

      // Handle expiration
      if (cookie.expirationDate) {
        cookieDetails.expirationDate = cookie.expirationDate;
      } else if (cookie.expires) {
        cookieDetails.expirationDate = cookie.expires;
      }

      try {
        await chrome.cookies.set(cookieDetails);
        console.log(`Set cookie: ${cookie.name}`);
      } catch (cookieError) {
        console.warn(`Failed to set cookie ${cookie.name}:`, cookieError);
      }
    }

    // Open new tab with the URL
    const tab = await chrome.tabs.create({ url: websiteUrl, active: true });

    console.log(`Session launched successfully in tab ${tab.id}`);

    return {
      success: true,
      tabId: tab.id,
      message: `Launched ${websiteName} with ${cookies.length} cookies`
    };

  } catch (error) {
    console.error('Launch failed:', error);
    throw error;
  }
}

// Log when extension is installed/updated
chrome.runtime.onInstalled.addListener((details) => {
  console.log('Neo Session Launcher installed/updated:', details.reason);
});
