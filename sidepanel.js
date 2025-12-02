// API endpoints
const RAG_API_URL = "https://qdrant-agentic.onrender.com/rag"; // adjust if needed
const MCP_API_URL = "https://quiet-tomato-cat.fastmcp.app/mcp";

// DOM elements
const chatArea = document.getElementById("chat-area");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const clearBtn = document.getElementById("clear-btn");
const voiceBtn = document.getElementById("voice-btn");
const attachBtn = document.getElementById("attach-btn");
const backendSelect = document.getElementById("backend-select");

// Load chat history
loadChatHistory();

// Events
sendBtn.addEventListener("click", handleSend);

clearBtn.addEventListener("click", clearChat);

userInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});

// Placeholder buttons
voiceBtn.addEventListener("click", () => {
  console.log("Voice input clicked - implement speech recognition");
});

attachBtn.addEventListener("click", () => {
  console.log("Attach clicked - implement file upload");
});

async function handleSend() {
  const message = userInput.value.trim();
  if (!message) return;

  // Remove empty state
  const emptyState = chatArea.querySelector(".empty-state");
  if (emptyState) {
    emptyState.remove();
  }
  chatArea.classList.add("has-messages");

  // Disable input
  userInput.disabled = true;
  sendBtn.disabled = true;

  // Add user message
  addMessage(message, "user");
  userInput.value = "";

  // Typing indicator
  const typingIndicator = addTypingIndicator();

  try {
    const selectedBackend = backendSelect?.value || "rag";
    const API_URL = selectedBackend === "mcp" ? MCP_API_URL : RAG_API_URL;

    const body =
      selectedBackend === "mcp"
        ? { input: message } // adjust to your MCP payload
        : { query: message }; // adjust to your RAG payload

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();

    typingIndicator.remove();

    const aiResponse =
      data.output ||
      data.result ||
      data.answer ||
      data.response ||
      data.message ||
      data.text ||
      JSON.stringify(data, null, 2) ||
      "No response received";

    addMessage(aiResponse, "assistant");
  } catch (err) {
    console.error("Error calling API:", err);
    typingIndicator.remove();
    addMessage("Sorry, I encountered an error. Please try again.", "assistant");
  } finally {
    userInput.disabled = false;
    sendBtn.disabled = false;
    userInput.focus();
    saveChatHistory();
  }
}

// Add a chat message
function addMessage(text, sender) {
  const messageDiv = document.createElement("div");
  messageDiv.className = `message ${sender}-message`;

  const avatarDiv = document.createElement("div");
  avatarDiv.className = "message-avatar";
  avatarDiv.textContent = sender === "user" ? "U" : "A";

  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";

  const bubbleDiv = document.createElement("div");
  bubbleDiv.className = "message-bubble";

  const textDiv = document.createElement("div");
  textDiv.className = "message-text";
  textDiv.textContent = text;

  bubbleDiv.appendChild(textDiv);
  contentDiv.appendChild(bubbleDiv);

  messageDiv.appendChild(avatarDiv);
  messageDiv.appendChild(contentDiv);
  chatArea.appendChild(messageDiv);

  chatArea.classList.add("has-messages");
  chatArea.scrollTop = chatArea.scrollHeight;

  return messageDiv;
}

// Typing indicator
function addTypingIndicator() {
  const messageDiv = document.createElement("div");
  messageDiv.className = "message assistant-message";
  messageDiv.id = "typing-indicator";

  const avatarDiv = document.createElement("div");
  avatarDiv.className = "message-avatar";
  avatarDiv.textContent = "A";

  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";

  const bubbleDiv = document.createElement("div");
  bubbleDiv.className = "message-bubble";

  const typingDiv = document.createElement("div");
  typingDiv.className = "typing-indicator";
  typingDiv.innerHTML = "<span></span><span></span><span></span>";

  bubbleDiv.appendChild(typingDiv);
  contentDiv.appendChild(bubbleDiv);
  messageDiv.appendChild(avatarDiv);
  messageDiv.appendChild(contentDiv);
  chatArea.appendChild(messageDiv);

  chatArea.scrollTop = chatArea.scrollHeight;

  return messageDiv;
}

// Clear chat
function clearChat() {
  chatArea.innerHTML = `
    <div class="empty-state">
      <div class="assistant-icon">
        <svg width="100" height="100" viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="40" stroke="currentColor" stroke-width="3" opacity="0.3"/>
          <circle cx="50" cy="50" r="30" stroke="currentColor" stroke-width="3" opacity="0.5"/>
          <circle cx="50" cy="50" r="20" stroke="currentColor" stroke-width="3" opacity="0.7"/>
          <circle cx="50" cy="50" r="10" fill="currentColor"/>
        </svg>
      </div>
      <h2>Assistant</h2>
    </div>
  `;
  chatArea.classList.remove("has-messages");
  chrome.storage.local.remove("chatHistory");
}

// Save chat history
function saveChatHistory() {
  const messages = [];

  chatArea.querySelectorAll(".message").forEach((msg) => {
    if (msg.id === "typing-indicator") return;

    const isUser = msg.classList.contains("user-message");
    const textDiv = msg.querySelector(".message-text");
    if (textDiv) {
      messages.push({
        text: textDiv.textContent,
        sender: isUser ? "user" : "assistant"
      });
    }
  });

  chrome.storage.local.set({ chatHistory: messages });
}

// Load chat history
function loadChatHistory() {
  chrome.storage.local.get(["chatHistory"], (result) => {
    const history = result.chatHistory;
    if (history && history.length > 0) {
      chatArea.innerHTML = "";
      chatArea.classList.add("has-messages");

      history.forEach((msg) => {
        addMessage(msg.text, msg.sender);
      });
    }
  });
}



