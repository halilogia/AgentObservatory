import crypto from 'node:crypto';

export type EventType =
  | 'ui.published'
  | 'ui.updated'
  | 'ui.deleted'
  | 'ui.action'
  | 'ui.continuation'
  | 'task.started'
  | 'turn.started'
  | 'tool.invoked'
  | 'tool.completed'
  | 'permission.requested'
  | 'permission.resolved'
  | 'message.delta'
  | 'usage.updated'
  | 'turn.completed'
  | 'task.completed'
  | 'task.failed'
  | 'task.cancelled';

// 'freebuff' ve 'copilot' artık çalıştırılmaz; yalnız eski kayıtları okumak için durur
export type AgentType = 'claude' | 'codex' | 'agy' | 'hermes' | 'ollama' | 'opencode' | 'freebuff' | 'commandcode' | 'cline' | 'lmstudio' | 'copilot';

export type TaskTier = 1 | 2 | 3; // 1: Native Stream, 2: Hook/OTel, 3: File Fallback

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface TaskUsage {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
}

export interface ToolCall {
  id?: string;
  name: string;
  input: Record<string, any>;
  timestamp: number;
}

export interface TaskEvent {
  id: string;
  taskId: string;
  sessionId: string | null;
  agent: AgentType;
  tier: TaskTier;
  type: EventType;
  data: Record<string, any>;
  timestamp: number;
  parentTaskId?: string;
}

export interface TaskSummary {
  taskId: string;
  sessionId: string | null;
  agent: AgentType;
  status: TaskStatus;
  prompt: string;
  model: string;
  cwd?: string;
  startTime: number;
  endTime: number | null;
  durationMs: number;
  toolsUsed: ToolCall[];
  assistantText: string;
  usage: TaskUsage;
  error: string | null;
  parentTaskId?: string;
}

export interface CreateEventParams {
  taskId: string;
  sessionId?: string | null;
  agent: AgentType;
  tier?: TaskTier;
  type: EventType;
  data?: Record<string, any>;
  timestamp?: number;
  parentTaskId?: string;
}

export function createEvent(params: CreateEventParams): TaskEvent {
  return {
    id: 'evt_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16),
    taskId: String(params.taskId),
    sessionId: params.sessionId ? String(params.sessionId) : null,
    agent: params.agent.toLowerCase() as AgentType,
    tier: (params.tier ?? 1) as TaskTier,
    type: params.type,
    data: params.data || {},
    timestamp: params.timestamp ?? Date.now(),
    ...(params.parentTaskId ? { parentTaskId: String(params.parentTaskId) } : {})
  };
}
