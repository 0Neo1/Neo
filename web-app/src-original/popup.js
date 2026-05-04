// Neo Session Launcher - Popup Script
document.addEventListener('DOMContentLoaded', () => {
  // Update version from manifest
  const version = chrome.runtime.getManifest().version;
  document.querySelector('.version').textContent = `v${version}`;
});
