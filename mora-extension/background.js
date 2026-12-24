// Also listed in manifest.json (host_permissions, content_scripts); see README.md
const MORA_APP_ORIGIN = "http://localhost:5173";
const MORA_APP_PATTERN = `${MORA_APP_ORIGIN}/*`;
const MENU_ID = "mora-keep";
const WEB_PATTERNS = ["http://*/*", "https://*/*"];

// One write at a time, or two quick captures would overwrite each other
let writes = Promise.resolve();
function queueCapture(payload) {
  writes = writes.then(() => new Promise((done) => writeCapture(payload, done)));
}

function forgetCaptures({ ids = [], url }) {
  writes = writes.then(async () => {
    const { mora_capture_queue: queue } = await chrome.storage.local.get({ mora_capture_queue: [] });
    await chrome.storage.local.set({
      mora_capture_queue: queue.filter((item) => !ids.includes(item.id) && !(url && item.url === url)),
    });
  }).catch(() => {});
}

function writeCapture(payload, done) {
  const { url, title, description, thumbnail, source, type, selectedText, metadata } = payload;

  chrome.storage.local.get({ mora_capture_queue: [] }, (result) => {
    const queue = [...(result?.mora_capture_queue ?? [])];

    const item = {
      id: crypto.randomUUID(),
      origin: "extension",
      timestamp: Date.now(),
      url,
      title,
      description: description || "",
      thumbnail: thumbnail || "",
      source: source || "web",
      type: type || "link",
      selectedText: selectedText || "",
      ...(metadata ? { metadata } : {}),
    };

    queue.push(item);

    chrome.storage.local.set({ mora_capture_queue: queue }, () => {
      done();
      if (chrome.runtime.lastError) return;
      chrome.tabs.query({ url: MORA_APP_PATTERN }, (tabs) => {
        for (const tab of tabs) {
          chrome.tabs.sendMessage(tab.id, { type: "MORA_CAPTURE", items: [item] })
            .catch(() => {
              // Bridge content script may be dead after extension reload — re-inject and retry
              chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["bridge.js"] })
                .then(() => setTimeout(() => {
                  chrome.tabs.sendMessage(tab.id, { type: "MORA_CAPTURE", items: [item] }).catch(() => {})
                }, 100))
                .catch(() => {})
            });
        }
      });
    });
  });
}

// Fails quietly on pages extensions may not touch (chrome://, web store)
function captureTab(tabId) {
  chrome.scripting.executeScript({ target: { tabId }, files: ["extractor.js"] }).catch(() => {});
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "PAGE_DATA") queueCapture(message.payload);
  if (message.type === "FORGET") forgetCaptures(message);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Keep in Mora",
      contexts: ["page", "link"],
      documentUrlPatterns: WEB_PATTERNS,
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  if (!info.linkUrl) {
    if (tab?.id !== undefined) captureTab(tab.id);
  } else if (/^https?:/i.test(info.linkUrl)) {
    queueCapture({ url: info.linkUrl, title: "" });
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "keep-page" && tab?.id !== undefined) captureTab(tab.id);
});
