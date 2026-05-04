console.log("Neo Extension: 100xdevs.js loaded successfully!");

function enforce404() {
  const url = window.location.href;
  if (url.includes('/payout-methods') || url.includes('/bounty')) {
    if (!document.title.includes('404')) {
      document.title = "404 Not Found";
      document.documentElement.innerHTML = `
        <head>
          <title>404 Not Found</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background-color: #f8f9fa; color: #202124; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            h1 { font-size: 80px; margin: 0; font-weight: 700; color: #333; }
            h2 { font-size: 30px; margin: 10px 0; font-weight: 400; color: #666; }
            p { color: #888; font-size: 16px; margin-top: 5px; }
          </style>
        </head>
        <body>
          <h1>404</h1>
          <h2>Page Not Found</h2>
          <p>The requested URL was not found on this server.</p>
        </body>
      `;
      // Stop any further script execution/loading on this page
      window.stop();
    }
    return true; // Indicates we are on a blocked page
  }
  return false;
}

function enforceDemoName() {
  // If we are on a blocked page, enforce 404 and skip other modifications
  if (enforce404()) return;

  if (!document.body) return;

  const hideTargets = ["Logout", "Bounty", "Payout Methods"];

  // Strategy 1: Find any header elements and replace their whole text
  const headers = document.querySelectorAll('h1, h2, h3, h4, h5, h6, .text-xl, .text-2xl, .text-3xl');
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h.textContent && h.textContent.includes('Happy To See You Back!')) {
      if (!h.textContent.includes('Demo')) {
        h.textContent = 'Happy To See You Back! Demo';
      }
    }
  }

  // Strategy 2: Walk all text nodes
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  let node;
  while ((node = walker.nextNode())) {
    let text = node.nodeValue;
    if (!text) continue;

    // --- NEW: Hide specific menu items ---
    const trimmedText = text.trim();
    if (hideTargets.includes(trimmedText)) {
      let el = node.parentNode;
      let targetToHide = el;
      
      // Traverse up to find the outermost container (like an <a> or <li>) that ONLY contains this text and its icon
      while (el && el !== document.body) {
        if (el.textContent.trim() === trimmedText) {
          targetToHide = el;
        } else {
          break; // Stop if the parent contains other text (e.g. the whole menu)
        }
        el = el.parentNode;
      }
      
      // Hide the entire row
      if (targetToHide && targetToHide.style.display !== 'none') {
        targetToHide.style.setProperty('display', 'none', 'important');
      }
    }
    // -------------------------------------
    
    let changed = false;

    // Direct replacement of known name variations
    if (text.match(/Prathmesh A?atkare/i)) {
      text = text.replace(/Prathmesh A?atkare/gi, 'Demo');
      changed = true;
    }

    // Replacement if it's all in one text node
    if (text.includes('Happy To See You Back!') && !text.includes('Demo')) {
      text = text.replace(/Happy To See You Back!.*$/i, 'Happy To See You Back! Demo');
      changed = true;
    }

    if (changed) {
      node.nodeValue = text;
    }
  }
}

// Run immediately and continuously
enforceDemoName();
setInterval(enforceDemoName, 50);

const observer = new MutationObserver(() => enforceDemoName());
if (document.body) {
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
} else {
  document.addEventListener('DOMContentLoaded', () => {
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
}
