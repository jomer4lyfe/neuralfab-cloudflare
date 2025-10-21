import { Env, ChatMessage } from "./types";

/**
 * Handles login API requests
 */
export async function handleLoginRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  try {
    const { username, password } = (await request.json()) as {
      username?: string;
      password?: string;
    };

    if (!username || !password) {
      return new Response(
        JSON.stringify({ success: false, message: "Missing credentials" }),
        { status: 400, headers: { "content-type": "application/json" } },
      );
    }

    // Query the D1 database for a matching user
    // Expect a table `users` with columns: id, username, password_hash
    // For simplicity this demo uses a plaintext password comparison; in production store hashed passwords.
    const res = await env.DB.prepare("SELECT id, username, password_hash FROM users WHERE username = ?").bind(username).all();

    if (!res || !res.results || res.results.length === 0) {
      return new Response(
        JSON.stringify({ success: false, message: "Invalid credentials" }),
        { status: 401, headers: { "content-type": "application/json" } },
      );
    }

    const user = res.results[0] as { id: number; username: string; password_hash: string };

    // NOTE: This is a demo. If your DB stores hashed passwords, verify using a hashing function.
    if (password !== user.password_hash) {
      return new Response(
        JSON.stringify({ success: false, message: "Invalid credentials" }),
        { status: 401, headers: { "content-type": "application/json" } },
      );
    }

    // On success, return a simple response. You can issue a JWT or set a cookie here.
    return new Response(
      JSON.stringify({ success: true, message: "Login successful", user: { id: user.id, username: user.username } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  } catch (error) {
    console.error("Login error:", error);
    return new Response(
      JSON.stringify({ error: "Failed to process login request" }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }
}

/**
 * Handles chat API requests
 */
export async function handleChatRequest(
  request: Request,
  env: Env,
  sysPrompt: string,
): Promise<Response> {
  // define secrets pulled from the Cloudflare dashboard
  const GATEWAY_TOKEN = env.LLM_CHAT_APP;
  const gateway = env.AI.gateway("neural-fab")
  try {
    // Parse JSON request body
    const { messages = [] } = (await request.json()) as {
      messages: ChatMessage[];
    };

    // Add system prompt if not present
    if (!messages.some((msg) => msg.role === "system")) {
      messages.unshift({ role: "system", content: sysPrompt });
    }
    // Model ID for Workers AI model
    // https://developers.cloudflare.com/workers-ai/models/
    const MODEL_ID = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
    const response = await env.AI.run(
      MODEL_ID,
      {
        messages,
        max_tokens: 1024,
      },
      {
        returnRawResponse: true,
        // Uncomment to use AI Gateway
        gateway: {
          id: "neural-fab", // env.GATEWAY_ID
          skipCache: false, // Set to true to bypass cache
          cacheTtl: 3600, // Cache time-to-live in seconds
        },
      },
    );

        // Return streaming response
    return response;
  } catch (error) {
    console.error("Error processing chat request:", error);
    return new Response(
      JSON.stringify({ error: "Failed to process request" }),
      {
        status: 500,
        headers: { "content-type": "application/json" },
      },
    );
  }
}
