// background.js

// Load API key from Chrome storage
let OPENAI_API_KEY = null;

// Initialize API key from storage
chrome.storage.sync.get(["apiKey"], (data) => {
  if (data.apiKey) {
    OPENAI_API_KEY = data.apiKey;
    console.log("API key loaded from storage");
  } else {
    console.log("No API key found in storage");
  }
});

// Listen for API key updates
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === "sync" && changes.apiKey) {
    OPENAI_API_KEY = changes.apiKey.newValue;
    console.log("API key updated from storage");
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log("Background received message:", request);

  if (request.action === "getHint") {
    console.log("Processing hint request:", {
      problem: request.problem?.substring(0, 100) + "...",
      query: request.query,
      hintLevel: request.hintLevel,
      url: request.url,
    });

    getAIHint(request.problem, request.query, request.hintLevel, request.url)
      .then((response) => {
        console.log("AI response received:", response);
        sendResponse({ reply: response });
      })
      .catch((error) => {
        console.error("Error in getAIHint:", error);
        sendResponse({
          reply: "⚠️ Error processing request: " + error.message,
        });
      });
    return true; // keeps sendResponse async
  }
});

// AI-powered question classification
async function classifyQuestion(userMessage, problem) {
  try {
    const classificationPrompt = `
You are a question classifier for a LeetCode Helper chatbot. Determine if the user's question is asking for help with coding/programming problems.

User's question: "${userMessage}"

Context (current page content): "${problem.substring(0, 500)}"

IMPORTANT: Only respond "YES" if the user is asking for help with coding, algorithms, data structures, or programming concepts. 

Examples:
- "Give me a hint for this problem" → YES
- "What's the approach?" → YES  
- "How do I solve this?" → YES
- "What algorithm should I use?" → YES
- "What's the time complexity?" → YES
- "What's the date today?" → NO
- "What's the weather?" → NO
- "Tell me a joke" → NO
- "How are you?" → NO
- "What time is it?" → NO
- "Hello" → NO

Respond with ONLY "YES" or "NO":`;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: classificationPrompt }],
        max_tokens: 10,
        temperature: 0,
      }),
    });

    if (!res.ok) {
      console.error("Classification API error:", res.status);
      // Fallback to simple keyword check if API fails
      return (
        userMessage.toLowerCase().includes("hint") ||
        userMessage.toLowerCase().includes("solve") ||
        userMessage.toLowerCase().includes("approach") ||
        userMessage.toLowerCase().includes("algorithm")
      );
    }

    const data = await res.json();
    const classification = data.choices?.[0]?.message?.content
      ?.trim()
      .toUpperCase();

    console.log("AI Classification result:", classification);
    return classification === "YES";
  } catch (error) {
    console.error("Classification error:", error);
    // Fallback to simple keyword check if API fails
    return (
      userMessage.toLowerCase().includes("hint") ||
      userMessage.toLowerCase().includes("solve") ||
      userMessage.toLowerCase().includes("approach") ||
      userMessage.toLowerCase().includes("algorithm")
    );
  }
}

async function getAIHint(problem, userMessage, hintLevel, url = "") {
  console.log("getAIHint called with:", {
    problem: problem?.substring(0, 50),
    userMessage,
    hintLevel,
    url,
  });

  // Validate inputs
  if (!problem || !userMessage) {
    console.error("Missing required parameters:", {
      problem: !!problem,
      userMessage: !!userMessage,
    });
    return "⚠️ Missing problem statement or user message.";
  }

  if (!OPENAI_API_KEY) {
    console.error("OpenAI API key not found");
    return "⚠️ API key not configured. Please check your configuration.";
  }

  // Smart detection: Multiple approaches
  let isCodingQuestion;

  // Approach 1: Check if we're on a coding platform (most reliable)
  const isOnCodingSite =
    url &&
    (url.includes("leetcode.com") ||
      url.includes("codeforces.com") ||
      url.includes("hackerrank.com") ||
      url.includes("codewars.com") ||
      url.includes("atcoder.jp"));

  if (isOnCodingSite) {
    // On coding site: Use AI to classify the question
    isCodingQuestion = await classifyQuestion(userMessage, problem);
  } else {
    // Not on coding site: More strict classification
    isCodingQuestion = await classifyQuestion(userMessage, problem);
  }

  console.log("Question analysis:", {
    userMessage,
    isCodingQuestion,
    problemSnippet: problem.substring(0, 100),
  });

  let prompt;

  if (isCodingQuestion) {
    prompt = `
You are a coding assistant for LeetCode problems.
Rules:
- Never give the full solution or code.
- Provide hints only.
- Adapt to hint level:
  * Level 1 → high-level idea.
  * Level 2 → step-by-step breakdown.
  * Level 3 → detailed pseudo-code style hints (but no full code).
- IMPORTANT: Keep your response concise and complete.
- Always stop before giving exact code.

Problem statement (truncated):
${problem}

User's question:
${userMessage}

Hint level: ${hintLevel}

Provide a complete, helpful hint:
`;
  } else {
    prompt = `
You are a LeetCode Helper chatbot designed ONLY for coding problems.

The user asked: "${userMessage}"

This question is NOT related to coding problems. You MUST respond with:

"I'm a LeetCode Helper designed specifically for coding problems. I can help you with hints, approaches, and solutions to coding challenges. Please ask me about a coding problem instead!"

Do not provide any other information or answer the user's question.
`;
  }

  try {
    console.log("Making API request to OpenAI...");
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`, // from config.js
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    console.log("API response status:", res.status);

    if (!res.ok) {
      const errorData = await res.json();
      console.error("API error response:", errorData);
      return `⚠️ API Error (${res.status}): ${
        errorData.error?.message || "Unknown error"
      }`;
    }

    const data = await res.json();
    console.log("API response data:", data);

    const response = data.choices?.[0]?.message?.content?.trim();
    if (!response) {
      console.error("No content in API response:", data);
      return "⚠️ No response from AI.";
    }

    return response;
  } catch (err) {
    console.error("Fetch error:", err);
    return `⚠️ Error fetching hint: ${err.message}`;
  }
}
