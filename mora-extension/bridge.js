function deliver(items) {
  // The app ignores payloads over 50 items
  for (let i = 0; i < items.length; i += 50) {
    window.postMessage({ source: "mora-extension", payload: items.slice(i, i + 50) }, window.location.origin)
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "MORA_CAPTURE") deliver(message.items || [])
})

// Messages from the Mora app. background.js owns the queue, so removals cannot overwrite a new capture.
window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin) return
  if (!event.data || event.data.source !== "mora-app") return
  const { type, ids, url } = event.data

  if (type === "REQUEST_PENDING") {
    chrome.storage.local.get({ mora_capture_queue: [] }, (result) => deliver(result.mora_capture_queue))
  }

  // Stored by the app
  if (type === "CAPTURES_KEPT" && Array.isArray(ids)) chrome.runtime.sendMessage({ type: "FORGET", ids })

  // Deleted in the app: its URL can be saved again
  if (type === "ITEM_DELETED" && url) chrome.runtime.sendMessage({ type: "FORGET", url })
})
