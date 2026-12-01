export type EventType =
  | "page_open"
  | "first_play"
  | "play"
  | "pause"
  | "seeking"
  | "seeked"
  | "ratechange"
  | "ended"
  | "heartbeat"
  | "exit";

export interface TelemetryEventPayload {
  eventId: string;
  visitorId: string;
  sessionId: string;
  audioId: string;
  eventType: EventType;
  eventTimestamp: string; // ISO UTC
  positionBefore?: number;
  positionAfter?: number;
  playbackRate: number;
  sequenceNumber: number;
  metadata?: Record<string, unknown>;
}

export interface AudioCatalogItem {
  id: string;
  title: string;
  description?: string | null;
  durationSeconds: number;
  displayOrder: number;
  storageKey: string;
  createdAt: string;
  streamToken: string;
}
