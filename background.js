// Background script for Neo Extension

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'NEO_LAUNCH') {
        handleLaunch(request.payload, sendResponse);
        return true; // Keep channel open for async response
    }
});

async function handleLaunch(payload, sendResponse) {
    try {
        const { websiteUrl, cookies } = payload;

        if (!websiteUrl || !cookies) {
            throw new Error('Missing websiteUrl or cookies');
        }

        // 1. Set cookies
        const urlObj = new URL(websiteUrl);
        const domain = urlObj.hostname;

        let setCookieCount = 0;

        for (const cookie of cookies) {
            try {
                // Prepare cookie details for chrome.cookies.set
                // Note: chrome.cookies.set requires specific properties

                // Calculate expiration
                let expirationDate = undefined;
                if (cookie.expirationDate) {
                    expirationDate = cookie.expirationDate;
                }

                // Determine domain (remove leading dot for API consistency if needed, but usually fine)
                let cookieDomain = cookie.domain || domain;

                const cookieDetails = {
                    url: websiteUrl, // The URL to associate the cookie with
                    name: cookie.name,
                    value: cookie.value,
                    domain: cookieDomain,
                    path: cookie.path || '/',
                    secure: cookie.secure,
                    httpOnly: cookie.httpOnly,
                    sameSite: cookie.sameSite,
                    storeId: cookie.storeId,
                    expirationDate: expirationDate
                };

                // Filter out undefined/null values
                Object.keys(cookieDetails).forEach(key =>
                    cookieDetails[key] === undefined && delete cookieDetails[key]
                );

                // Fix for "HostOnly" cookies (no domain specified in some exports)
                if (cookie.hostOnly) {
                    delete cookieDetails.domain;
                }

                await chrome.cookies.set(cookieDetails);
                setCookieCount++;
            } catch (err) {
                console.error(`Failed to set cookie ${cookie.name}:`, err);
            }
        }

        // 2. Create new tab
        const tab = await chrome.tabs.create({ url: websiteUrl, active: true });

        sendResponse({
            success: true,
            message: `Launched ${websiteUrl} with ${setCookieCount} cookies`,
            tabId: tab.id
        });

    } catch (error) {
        console.error('Launch error:', error);
        sendResponse({ success: false, error: error.message });
    }
}
