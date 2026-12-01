import type { Metadata } from "next";
import { getOrCreateVisitorSession, signStreamToken } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { ListenerPageClient } from "@/components/ListenerPageClient";
import { AudioCatalogItem } from "@/lib/telemetry-types";

export const metadata: Metadata = {
  title: "Shared Recordings - Google Drive",
  description: "Shared audio recordings folder",
  icons: {
    icon: "/drive-icon.svg",
    shortcut: "/drive-icon.svg",
  },
};

interface ListenPageProps {
  searchParams: Promise<{ invite?: string }>;
}

export default async function ListenPage({ searchParams }: ListenPageProps) {
  const { invite } = await searchParams;
  const headerList = await headers();
  const userAgent = headerList.get("user-agent") || undefined;
  const headerVisitorId = headerList.get("x-visitor-id") || undefined;
  const headerSessionId = headerList.get("x-session-id") || undefined;
  const ipAddress = headerList.get("x-client-ip") || undefined;
  const approximateRegion = headerList.get("x-client-region") || undefined;

  const session = await getOrCreateVisitorSession(
    invite,
    userAgent,
    headerVisitorId,
    headerSessionId,
    ipAddress,
    approximateRegion
  );

  let recipientLabel: string | undefined;
  if (session.invitationId) {
    const inv = await prisma.invitation.findUnique({
      where: { id: session.invitationId },
    });
    if (inv) recipientLabel = inv.recipientLabel;
  }

  const audioFiles = await prisma.audioFile.findMany({
    orderBy: { displayOrder: "asc" },
  });

  const recordings: AudioCatalogItem[] = audioFiles.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    durationSeconds: item.durationSeconds,
    displayOrder: item.displayOrder,
    storageKey: item.storageKey,
    createdAt: item.createdAt.toISOString(),
    streamToken: signStreamToken(item.id, session.visitorId, session.sessionId),
  }));

  return (
    <ListenerPageClient
      visitorId={session.visitorId}
      sessionId={session.sessionId}
      isNewVisitor={session.isNewVisitor}
      recipientLabel={recipientLabel}
      recordings={recordings}
    />
  );
}
