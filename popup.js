// Load settings
chrome.storage.sync.get(["enabled", "hintLevel", "apiKey"], (data) => {
  document.getElementById("enableChatbot").checked = data.enabled ?? true;
  // Map numeric hint levels to string values for display
  const hintLevelMap = { 1: "general", 2: "highlevel", 3: "pseudocode" };
  document.getElementById("hintLevel").value =
    hintLevelMap[data.hintLevel] ?? "general";
  // Load API key (masked for security)
  document.getElementById("apiKey").value = data.apiKey
    ? data.apiKey.substring(0, 8) +
      "..." +
      data.apiKey.substring(data.apiKey.length - 4)
    : "";
});

// Save settings
document.getElementById("enableChatbot").addEventListener("change", (e) => {
  console.log("Enable chatbot setting changed to:", e.target.checked);
  chrome.storage.sync.set({ enabled: e.target.checked }, () => {
    console.log("Enable chatbot setting saved:", e.target.checked);
  });
});

document.getElementById("hintLevel").addEventListener("change", (e) => {
  // Map string values back to numeric hint levels
  const hintLevelMap = { general: 1, highlevel: 2, pseudocode: 3 };
  chrome.storage.sync.set({ hintLevel: hintLevelMap[e.target.value] });
});

document.getElementById("apiKey").addEventListener("blur", (e) => {
  const apiKey = e.target.value.trim();
  if (apiKey && apiKey.startsWith("sk-")) {
    chrome.storage.sync.set({ apiKey: apiKey });
    // Show success feedback
    e.target.style.borderColor = "#27ae60";
    setTimeout(() => {
      e.target.style.borderColor = "#ddd";
    }, 1000);
  } else if (apiKey && !apiKey.includes("...")) {
    // Invalid key format
    e.target.style.borderColor = "#e74c3c";
    setTimeout(() => {
      e.target.style.borderColor = "#ddd";
    }, 1000);
  }
});
