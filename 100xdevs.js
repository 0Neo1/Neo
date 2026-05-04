console.log("Neo Extension: 100xdevs.js loaded successfully!");

function enforceDemoName() {
  if (!document.body) return;

  // Strategy 1: Find any header elements and replace their whole text
  const headers = document.querySelectorAll('h1, h2, h3, h4, h5, h6, .text-xl, .text-2xl, .text-3xl');
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h.textContent && h.textContent.includes('Happy To See You Back!')) {
      if (!h.textContent.includes('Demo')) {
        console.log("Neo Extension: Replaced header content");
        h.textContent = 'Happy To See You Back! Demo';
      }
    }
  }

  // Strategy 2: Walk all text nodes and aggressively replace names
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  let node;
  while ((node = walker.nextNode())) {
    let text = node.nodeValue;
    if (!text) continue;
    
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
