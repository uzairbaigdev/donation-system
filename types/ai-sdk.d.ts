/**
 * Compatibility declarations for the installed AI SDK package when its
 * published `dist/index.d.ts` is missing. Keep the surface used by this app
 * typed, including tool input inferred from Zod schemas.
 */
/* eslint @typescript-eslint/no-explicit-any: off, @typescript-eslint/no-unused-vars: off */
declare module "ai" {
  import type { ZodTypeAny, output } from "zod";

  export type UIMessage<Tools = Record<string, unknown>> = {
    id: string;
    role: "system" | "user" | "assistant";
    parts: Array<{ type: string; text?: string; output?: unknown; [key: string]: unknown }>;
    [key: string]: unknown;
  };
  export type LanguageModel = any;
  export type UITools = Record<string, unknown>;
  export type ChatInit<Message extends UIMessage = UIMessage> = { messages?: Message[]; [key: string]: unknown };
  export type CompletionRequestOptions<Body extends object = object> = any;
  export type CreateUIMessage<Message extends UIMessage = UIMessage> = any;
  export type DeepPartial<Value> = any;
  export type DynamicToolUIPart<Tools = UITools> = any;
  export type Experimental_RealtimeServerEvent = any;
  export type Experimental_RealtimeSessionOptions = any;
  export type Experimental_RealtimeState = { session?: Record<string, unknown> };
  export type ToolUIPart<Tools = UITools> = any;
  export type UseCompletionOptions<Body extends object = object> = any;

  export class AbstractChat<Message extends UIMessage = UIMessage> {
    messages: Message[];
    status: "submitted" | "streaming" | "ready" | "error";
    error: Error | undefined;
    sendMessage: (...args: any[]) => Promise<void>;
    regenerate: (...args: any[]) => Promise<void>;
    stop: (...args: any[]) => void;
    resumeStream: (...args: any[]) => Promise<void>;
    addToolResult: (...args: any[]) => void;
    addToolOutput: (...args: any[]) => void;
    addToolApprovalResponse: (...args: any[]) => void;
    clearError: (...args: any[]) => void;
    experimental_queuedMessages: Message[];
    experimental_removeQueuedMessage: (...args: any[]) => void;
    experimental_sendQueuedMessageNow: (...args: any[]) => void;
  }

  export class Experimental_AbstractRealtimeSession {
    connect: (...args: any[]) => Promise<void>;
    close: (...args: any[]) => void;
    sendEvent: (...args: any[]) => void;
  }

  export class DefaultChatTransport {
    constructor(options: { api?: string; body?: Record<string, unknown>; [key: string]: unknown });
  }

  export function convertToModelMessages(messages: UIMessage[]): Promise<any[]>;
  export function stepCountIs(count: number): any;
  export function streamText(options: {
    model: LanguageModel;
    system?: string;
    messages?: any[];
    tools?: Record<string, unknown>;
    stopWhen?: any;
    onFinish?: (event: { text: string }) => void | Promise<void>;
  }): { toUIMessageStreamResponse(options?: { headers?: HeadersInit }): Response };
  export function tool<Schema extends ZodTypeAny>(definition: {
    description?: string;
    inputSchema: Schema;
    execute: (input: output<Schema>) => unknown | Promise<unknown>;
  }): unknown;
}
