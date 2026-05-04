/**
 * Neo Session Launcher - Content Script
 * Bridges communication between Neo web page and extension
 */

// Inject a flag so the page knows extension is installed
window.NEO_EXTENSION_INSTALLED = true;

// Dispatch event to notify page that extension is ready
window.dispatchEvent(new CustomEvent('neo-extension-ready', {
  detail: { version: chrome.runtime.getManifest().version }
}));

// Listen for launch requests from the web page
window.addEventListener('neo-launch-session', async (event) => {
  const data = event.detail;
  console.log('Neo Extension: Launch request received', data);

  try {
    // Send to background script
    const response = await chrome.runtime.sendMessage({
      action: 'launchSession',
      data: data
    });

    // Dispatch result back to page
    window.dispatchEvent(new CustomEvent('neo-launch-result', {
      detail: response
    }));

  } catch (error) {
    console.error('Neo Extension: Launch failed', error);
    window.dispatchEvent(new CustomEvent('neo-launch-result', {
      detail: { success: false, error: error.message }
    }));
  }
});

// Respond to extension check requests
window.addEventListener('neo-check-extension', () => {
  window.dispatchEvent(new CustomEvent('neo-extension-status', {
    detail: { installed: true, version: chrome.runtime.getManifest().version }
  }));
});

console.log('Neo Session Launcher extension loaded');
