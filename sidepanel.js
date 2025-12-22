// ===== CONFIG =====
const LOGIN_API_URL = "https://wiki.officevg.com/graphql";
const CHAT_API_URL  = "https://doc-embedding.officevg.com/rag"; // adjust if needed



let authToken = null;
let currentUsername = null;


// ===== DOM =====
const loginOverlay   = document.getElementById("login-overlay");
const loginForm      = document.getElementById("login-form");
const loginEmail     = document.getElementById("login-email");
const loginPassword  = document.getElementById("login-password");
const loginBtn       = document.getElementById("login-btn");
const loginError     = document.getElementById("login-error");

const authStatus     = document.getElementById("auth-status");
const logoutBtn      = document.getElementById("logout-btn");

const chatArea       = document.getElementById("chat-area");
const userInput      = document.getElementById("user-input");
const sendBtn        = document.getElementById("send-btn");
const clearBtn       = document.getElementById("clear-btn");
const voiceBtn       = document.getElementById("voice-btn");
const attachBtn      = document.getElementById("attach-btn");

// ===== INIT =====
loadAuthToken();

function loadAuthToken() {
  chrome.storage.local.get(["authToken", "authUsername", "chatHistory"], (result) => {
    authToken = result.authToken || null;
    currentUsername = result.authUsername || null;

    if (authToken) {
      hideLoginOverlay();
      updateAuthStatus(true, currentUsername);
      if (result.chatHistory && result.chatHistory.length > 0) {
        chatArea.innerHTML = "";
        result.chatHistory.forEach(msg => addMessage(msg.text, msg.sender));
      }
    } else {
      showLoginOverlay();
      updateAuthStatus(false);
    }
  });
}

function showLoginOverlay() {
  loginOverlay.classList.remove("hidden");
}

function hideLoginOverlay() {
  loginOverlay.classList.add("hidden");
}

function updateAuthStatus(signedIn, username) {
  if (signedIn) {
    authStatus.classList.remove("status-signed-out");
    authStatus.classList.add("status-signed-in");
    authStatus.textContent = username ? `Signed in as ${username}` : "Signed in";
  } else {
    authStatus.classList.remove("status-signed-in");
    authStatus.classList.add("status-signed-out");
    authStatus.textContent = "Signed out";
  }
}

// ===== AUTH HANDLER =====
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  loginError.style.display = "none";
  loginBtn.disabled = true;
  loginBtn.textContent = "Logging in...";

  const username = loginEmail.value.trim();
  const password = loginPassword.value;

  const loginMutation = `
    mutation ($username: String!, $password: String!, $strategy: String!) {
      authentication {
        login(username: $username, password: $password, strategy: $strategy) {
          responseResult {
            succeeded
            errorCode
            slug
            message
            __typename
          }
          jwt
          mustChangePwd
          mustProvideTFA
          mustSetupTFA
          continuationToken
          redirect
          tfaQRImage
          __typename
        }
        __typename
      }
    }
  `;

  const payload = [
    {
      operationName: null,
      variables: {
        username,
        password,
        strategy: "local"
      },
      extensions: {},
      query: loginMutation
    }
  ];

  try {
    const res = await fetch(LOGIN_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Login request failed: ${res.status}`);
    }

    const json = await res.json();
    const root = Array.isArray(json) ? json[0] : json;
    const loginNode = root?.data?.authentication?.login;
    const result = loginNode?.responseResult;
    const token = loginNode?.jwt;

    if (!result?.succeeded || !token) {
      const msg =
        result?.message ||
        "Login failed. Please check your credentials.";
      throw new Error(msg);
    }

    // Save JWT and username
    authToken = token;
    currentUsername = username;
    chrome.storage.local.set({ authToken: token, authUsername: username });

    // Reset login UI
    loginPassword.value = "";
    loginBtn.disabled = false;
    loginBtn.textContent = "Log in";

    // Hide login modal and update status pill
    hideLoginOverlay();
    updateAuthStatus(true, username);

    // Optional: small system message in chat
    addMessage("✅ Signed in successfully.", "assistant");
    saveChatHistory();
  } catch (err) {
    console.error("Login error:", err);
    loginError.textContent = err.message || "Invalid username/password or server error.";
    loginError.style.display = "block";
    loginBtn.disabled = false;
    loginBtn.textContent = "Log in";
  }
});

// ===== LOGOUT =====
logoutBtn.addEventListener("click", () => {
  authToken = null;
  currentUsername = null;
  chrome.storage.local.remove(["authToken", "authUsername", "chatHistory"], () => {
    chatArea.innerHTML = `
      <div class="empty-state">
        <div class="assistant-icon">
          <svg width="80" height="80" viewBox="0 0 100 100" fill="none">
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
    showLoginOverlay();
    updateAuthStatus(false);
  });

});

// ===== CHAT HANDLERS =====
sendBtn.addEventListener("click", handleSend);
clearBtn.addEventListener("click", clearChat);

userInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});

voiceBtn.addEventListener("click", () => {
  console.log("Voice input clicked - implement speech recognition");
});

attachBtn.addEventListener("click", () => {
  console.log("Attach clicked - implement file upload");
});

async function handleSend() {
  const message = userInput.value.trim();
  if (!message) return;

  if (!authToken) {
    showLoginOverlay();
    return;
  }

  // Remove empty state if present
  const emptyState = chatArea.querySelector(".empty-state");
  if (emptyState) emptyState.remove();
  chatArea.classList.add("has-messages");

  // Disable input while sending
  userInput.disabled = true;
  sendBtn.disabled = true;

  // Add user message
  addMessage(message, "user");
  userInput.value = "";

  // Typing indicator
  const typingIndicator = addTypingIndicator();

  try {
    const res = await fetch(CHAT_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // "Authorization": `Bearer ${authToken}`
      },
      body: JSON.stringify({
        // Adjust to your RAG API request shape
        query: message,
        llm_provider: "claude",
        limit: 3
      })
    });

    if (!res.ok) {
      throw new Error(`Chat API error: ${res.status}`);
    }

    const data = await res.json();

    typingIndicator.remove();

    const aiResponse =
      data.answer ||
      data.response ||
      data.message ||
      data.text ||
      JSON.stringify(data, null, 2) ||
      "No response received";

    addMessage(aiResponse, "assistant");
  } catch (err) {
    console.error("Chat error:", err);
    typingIndicator.remove();
    addMessage("Error calling the assistant. Please try again.", "assistant");
  } finally {
    userInput.disabled = false;
    sendBtn.disabled = false;
    userInput.focus();
    saveChatHistory();
  }
}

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

  chatArea.scrollTop = chatArea.scrollHeight;
}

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

function clearChat() {
  chatArea.innerHTML = `
    <div class="empty-state">
      <div class="assistant-icon">
        <svg width="80" height="80" viewBox="0 0 100 100" fill="none">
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
