// Content script for Neo Web App (localhost)

// Listen for messages from the Web App (window.postMessage)
window.addEventListener('message', (event) => {
    // We only accept messages from ourselves
    if (event.source !== window) return;

    if (event.data.type && (event.data.type === 'NEO_LAUNCH_REQUEST')) {
        console.log('Neo Extension: Received launch request from Web App');

        // Forward to background script
        chrome.runtime.sendMessage({
            type: 'NEO_LAUNCH',
            payload: event.data.payload
        }, (response) => {
            // Send response back to Web App
            window.postMessage({
                type: 'NEO_LAUNCH_RESPONSE',
                response: response
            }, '*');
        });
    }
});

// Inject a marker to let the Web App know the extension is installed and active
const script = document.createElement('script');
script.textContent = 'window.NEO_EXTENSION_INSTALLED = true; window.dispatchEvent(new CustomEvent("neo-extension-ready"));';
(document.head || document.documentElement).appendChild(script);
script.remove();

console.log('Neo Extension: Content script active on Web App');
