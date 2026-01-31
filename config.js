// config.js
// API key should be set via Chrome storage for security
// Users can set their own API key through the extension popup

// Make API key available globally for importScripts
// This will be loaded from Chrome storage in background.js
self.OPENAI_API_KEY = null;
