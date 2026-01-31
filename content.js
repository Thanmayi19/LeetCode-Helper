console.log("Content script loaded on coding website");
console.log("Current page URL:", window.location.href);
console.log("Document ready state:", document.readyState);

// Wait for DOM to be ready before injecting chatbot
function initializeChatbot() {
  try {
    // Check if chatbot already exists to prevent duplicates
    if (document.getElementById("leetcode-helper-chatbot")) {
      console.log("Chatbot already exists, skipping initialization");
      return;
    }

    // Check if chatbot is enabled first
    chrome.storage.sync.get(["enabled"], (data) => {
      try {
        console.log("Storage data retrieved:", data);
        if (data.enabled === false) {
          console.log("Chatbot is disabled, skipping initialization");
          return;
        }

        console.log("Initializing chatbot...");

        // Inject chatbot container into page
        const chatbot = document.createElement("div");
        chatbot.id = "leetcode-helper-chatbot";
        chatbot.innerHTML = `
          <div class="chatbot-header">💡 LeetCode Helper</div>
          <div class="chatbot-body" id="chatBody"></div>
          <div class="chatbot-input-area">
            <input type="text" id="chatInput" placeholder="Ask for a hint..." />
            <button id="sendBtn">Send</button>
          </div>
          <div class="resize-handle"></div>
        `;
        document.body.appendChild(chatbot);

        // Load saved position and size
        chrome.storage.sync.get(["chatbotPosition", "chatbotSize"], (data) => {
          if (data.chatbotPosition) {
            chatbot.style.bottom = data.chatbotPosition.bottom;
            chatbot.style.right = data.chatbotPosition.right;
          }
          if (data.chatbotSize) {
            chatbot.style.width = data.chatbotSize.width;
            chatbot.style.height = data.chatbotSize.height;
          }
        });

        // Send message handler
        const sendBtn = document.getElementById("sendBtn");
        const chatInput = document.getElementById("chatInput");

        if (!sendBtn || !chatInput) {
          console.error("Failed to find required DOM elements for chatbot");
          return;
        }

        sendBtn.addEventListener("click", () => {
          const input = chatInput.value.trim();
          if (!input) return;

          console.log("User sent message:", input);

          // Extract problem statement more intelligently
          let problem = "";

          // Try to find the actual problem content on LeetCode
          const problemSelectors = [
            '[data-cy="question-detail-main-tabs"]',
            ".question-content",
            '[data-cy="question-title"]',
            ".css-v3d350",
            '[role="tabpanel"]',
            ".content__u3I1",
          ];

          for (const selector of problemSelectors) {
            const element = document.querySelector(selector);
            if (element && element.innerText.trim()) {
              problem = element.innerText.slice(0, 1000); // Get more content for better context
              console.log("Found problem using selector:", selector);
              break;
            }
          }

          // Fallback to page title or first meaningful content
          if (!problem) {
            const title = document.title;
            const firstContent = document.querySelector(
              "main, article, .content, .problem"
            )?.innerText;
            problem =
              title + (firstContent ? "\n" + firstContent.slice(0, 500) : "");
            console.log("Using fallback problem extraction");
          }

          console.log("Extracted problem:", problem.substring(0, 100) + "...");

          // Get user's preferred hint level from chrome.storage
          chrome.storage.sync.get(["hintLevel"], ({ hintLevel }) => {
            console.log("Retrieved hint level:", hintLevel);

            chrome.runtime.sendMessage(
              {
                action: "getHint", // matches background.js
                problem,
                query: input,
                hintLevel: hintLevel || 1, // default to 1
                url: window.location.href,
              },
              (response) => {
                console.log("Received response from background:", response);

                const chatBody = document.getElementById("chatBody");
                chatBody.innerHTML += `<div class="user-msg">${input}</div>`;

                if (chrome.runtime.lastError) {
                  console.error(
                    "Chrome runtime error:",
                    chrome.runtime.lastError
                  );
                  chatBody.innerHTML += `<div class="ai-msg">⚠️ Extension error: ${chrome.runtime.lastError.message}</div>`;
                } else if (response?.reply) {
                  chatBody.innerHTML += `<div class="ai-msg">${response.reply}</div>`;
                } else {
                  console.error("No response received from background script");
                  chatBody.innerHTML += `<div class="ai-msg">⚠️ No reply from AI. Check console for errors.</div>`;
                }

                chatBody.scrollTop = chatBody.scrollHeight;
              }
            );
          });

          chatInput.value = ""; // clear input box
        });

        // Double-click header to reset position
        const header = document.querySelector(".chatbot-header");
        const resizeHandle = document.querySelector(".resize-handle");

        if (header) {
          header.addEventListener("dblclick", () => {
            console.log("Resetting chatbox position");
            chatbot.style.bottom = "20px";
            chatbot.style.right = "20px";
            chatbot.style.top = "auto";
            chatbot.style.left = "auto";

            // Save reset position
            chrome.storage.sync.set({
              chatbotPosition: {
                bottom: "20px",
                right: "20px",
              },
            });
          });
        } else {
          console.error("Failed to find chatbot header element");
        }

        // Enter key to send message
        chatInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault(); // Prevent form submission or new line
            sendBtn.click(); // Trigger send button
          }
        });

        // Keyboard shortcut to reset chatbox position (Ctrl+Shift+R)
        document.addEventListener("keydown", (e) => {
          if (e.ctrlKey && e.shiftKey && e.key === "R") {
            e.preventDefault();
            console.log("Resetting chatbox position via keyboard shortcut");
            chatbot.style.bottom = "20px";
            chatbot.style.right = "20px";
            chatbot.style.top = "auto";
            chatbot.style.left = "auto";

            // Save reset position
            chrome.storage.sync.set({
              chatbotPosition: {
                bottom: "20px",
                right: "20px",
              },
            });

            // Show temporary notification
            showNotification("Chatbox position reset!");
          }
        });

        // Function to show temporary notification
        function showNotification(message) {
          const notification = document.createElement("div");
          notification.textContent = message;
          notification.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: #2c3e50;
            color: white;
            padding: 10px 20px;
            border-radius: 5px;
            z-index: 10000;
            font-family: Arial, sans-serif;
            font-size: 14px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
          `;

          document.body.appendChild(notification);

          setTimeout(() => {
            notification.remove();
          }, 2000);
        }

        // Drag and resize functionality
        let isDragging = false;
        let isResizing = false;
        let startX, startY, startWidth, startHeight, startBottom, startRight;

        // Define functions outside of event listeners to avoid scope issues
        function handleDrag(e) {
          if (!isDragging) return;

          const newBottom = window.innerHeight - e.clientY + startY;
          const newRight = window.innerWidth - e.clientX + startX;

          // Better constraints to keep header visible
          const minBottom = 50; // Keep at least 50px from bottom to show header
          const maxBottom = window.innerHeight - 50;
          const minRight = 50; // Keep at least 50px from right edge
          const maxRight = window.innerWidth - 50;

          chatbot.style.bottom =
            Math.min(Math.max(newBottom, minBottom), maxBottom) + "px";
          chatbot.style.right =
            Math.min(Math.max(newRight, minRight), maxRight) + "px";
          chatbot.style.top = "auto";
          chatbot.style.left = "auto";
        }

        function handleResize(e) {
          if (!isResizing) return;

          const deltaX = startX - e.clientX;
          const deltaY = e.clientY - startY;

          const newWidth = Math.max(200, Math.min(500, startWidth + deltaX));
          const newHeight = Math.max(200, Math.min(600, startHeight + deltaY));

          console.log("Resizing:", { deltaX, deltaY, newWidth, newHeight });

          chatbot.style.width = newWidth + "px";
          chatbot.style.height = newHeight + "px";

          // Adjust position to keep bottom-right corner in place
          const widthDiff = newWidth - startWidth;
          const heightDiff = newHeight - startHeight;

          chatbot.style.right = Math.max(0, startRight - widthDiff) + "px";
          chatbot.style.bottom = Math.max(0, startBottom - heightDiff) + "px";
        }

        function stopDrag() {
          if (isDragging) {
            isDragging = false;
            chatbot.classList.remove("chatbot-dragging");

            // Save position
            chrome.storage.sync.set({
              chatbotPosition: {
                bottom: chatbot.style.bottom,
                right: chatbot.style.right,
              },
            });

            document.removeEventListener("mousemove", handleDrag);
            document.removeEventListener("mouseup", stopDrag);
          }
        }

        function stopResize() {
          if (isResizing) {
            isResizing = false;
            chatbot.classList.remove("chatbot-resizing");

            // Save size and position
            chrome.storage.sync.set({
              chatbotSize: {
                width: chatbot.style.width,
                height: chatbot.style.height,
              },
              chatbotPosition: {
                bottom: chatbot.style.bottom,
                right: chatbot.style.right,
              },
            });

            document.removeEventListener("mousemove", handleResize);
            document.removeEventListener("mouseup", stopResize);
          }
        }

        // Header drag functionality
        if (header) {
          header.addEventListener("mousedown", (e) => {
            if (e.target.classList.contains("resize-handle")) return;

            isDragging = true;
            chatbot.classList.add("chatbot-dragging");

            const rect = chatbot.getBoundingClientRect();
            startX = e.clientX - rect.left;
            startY = e.clientY - rect.top;

            document.addEventListener("mousemove", handleDrag);
            document.addEventListener("mouseup", stopDrag);
            e.preventDefault();
          });
        }

        // Resize handle functionality
        if (resizeHandle) {
          resizeHandle.addEventListener("mousedown", (e) => {
            console.log("Resize handle clicked!");
            isResizing = true;
            chatbot.classList.add("chatbot-resizing");

            const rect = chatbot.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            startWidth = rect.width;
            startHeight = rect.height;
            startBottom = parseInt(getComputedStyle(chatbot).bottom);
            startRight = parseInt(getComputedStyle(chatbot).right);

            console.log("Starting resize:", {
              startWidth,
              startHeight,
              startX,
              startY,
            });

            document.addEventListener("mousemove", handleResize);
            document.addEventListener("mouseup", stopResize);
            e.preventDefault();
            e.stopPropagation(); // Prevent triggering drag
          });
        } else {
          console.error("Failed to find resize handle element");
        }
      } catch (error) {
        console.error("Error in chatbot initialization:", error);
      }
    }); // Close the chrome.storage.sync.get callback
  } catch (error) {
    console.error("Error in initializeChatbot function:", error);
  }
}

// Listen for enable/disable changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  try {
    if (namespace === "sync" && changes.enabled !== undefined) {
      console.log("Enable/disable setting changed:", changes.enabled.newValue);

      if (changes.enabled.newValue === false) {
        // Disable: Remove chatbot if it exists
        const chatbot = document.getElementById("leetcode-helper-chatbot");
        if (chatbot) {
          chatbot.remove();
          console.log("Chatbot removed - disabled");
        }
      } else {
        // Enable: Initialize chatbot if it doesn't exist
        const chatbot = document.getElementById("leetcode-helper-chatbot");
        if (!chatbot) {
          console.log("Enabling chatbot...");
          initializeChatbot();
        }
      }
    }
  } catch (error) {
    console.error("Error in storage change listener:", error);
  }
});

// Initialize chatbot when DOM is ready
console.log("About to initialize chatbot...");
if (document.readyState === "loading") {
  console.log("DOM is still loading, waiting for DOMContentLoaded");
  document.addEventListener("DOMContentLoaded", () => {
    console.log("DOMContentLoaded fired, initializing chatbot");
    try {
      initializeChatbot();
    } catch (error) {
      console.error("Error initializing chatbot:", error);
    }
  });
} else {
  // DOM is already ready
  console.log("DOM is already ready, initializing chatbot immediately");
  try {
    initializeChatbot();
  } catch (error) {
    console.error("Error initializing chatbot:", error);
  }
}
