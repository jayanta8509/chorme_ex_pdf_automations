// Background service worker
// Handles extension lifecycle events

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('AI PDF Form Filler installed!');
    
    // Open welcome page or show notification
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icon48.png',
      title: 'AI PDF Form Filler Installed!',
      message: 'Click the extension icon to start auto-filling forms with your PDFs.'
    });
  }
});

// Listen for messages from popup or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'log') {
    console.log('AI PDF Form Filler:', request.message);
  }
  return true;
});

// Optional: Add context menu
chrome.contextMenus.create({
  id: 'fillFormWithPDF',
  title: 'Fill form with PDF data',
  contexts: ['page']
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'fillFormWithPDF') {
    // Trigger popup to open
    chrome.action.openPopup();
  }
});