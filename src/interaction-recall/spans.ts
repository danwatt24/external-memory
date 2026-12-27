import type { Interaction } from "./schema.js";

export function responseSpan(messages: Interaction[]) {
  const end = messages[messages.length - 1];
  return {
    id: end.id,
    source: end.source,
    sessionId: end.sessionId,
    complete: end.contentType === "final_answer",
    messages,
  };
}

export type ResponseSpan = ReturnType<typeof responseSpan>;

export type SearchResult = {
  span: ResponseSpan;
  matchedIds: number[];
  excerpts: { role: string; content: string }[];
};
