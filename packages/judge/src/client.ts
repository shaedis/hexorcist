/**
 * OpenAI-compatible chat-completions client (works with LiteLLM, vLLM, Ollama, most gateways).
 * - Redirects are not followed, so the Authorization header can not be forwarded elsewhere.
 * - Errors never include the response body, the prompt, or the API key.
 */
import { JudgeError, type CompletionRequest, type JudgeClient, type JudgeConfig } from "./types.js";

export function createOpenAiCompatibleClient(
  config: JudgeConfig,
  fetchImpl: typeof fetch = fetch,
): JudgeClient {
  const url = `${config.baseUrl}/chat/completions`;
  return {
    async complete(req: CompletionRequest): Promise<string> {
      let res: Response;
      try {
        res = await fetchImpl(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            temperature: 0,
            max_tokens: config.maxTokens,
            messages: [
              { role: "system", content: req.system },
              { role: "user", content: req.user },
            ],
          }),
          redirect: "error",
          signal: AbortSignal.timeout(config.timeoutMs),
        });
      } catch (e) {
        const name = (e as Error).name;
        if (name === "TimeoutError" || name === "AbortError") {
          throw new JudgeError("timeout", "The judge request timed out.");
        }
        throw new JudgeError("network", "The judge endpoint could not be reached.");
      }
      if (!res.ok) throw new JudgeError("http", `The judge endpoint returned HTTP ${res.status}.`, res.status);
      let data: unknown;
      try {
        data = await res.json();
      } catch {
        throw new JudgeError("bad-response", "The judge endpoint returned invalid JSON.");
      }
      const content = (data as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]?.message
        ?.content;
      if (typeof content !== "string") {
        throw new JudgeError("bad-response", "The judge endpoint returned an unexpected response shape.");
      }
      return content;
    },
  };
}
