import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@gramoss/db";
import { sanitizePlainText, sendMessageSchema } from "@gramoss/shared";
import { guardMutation, jsonError, parseBody } from "@/lib/api-helpers";
import { hydrateMessages } from "@/lib/queries";
import { publishUserEvent } from "@/lib/realtime";
import { getAuthContext } from "@/lib/security/session";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthContext(req);
  if (!auth) return jsonError("Authentication required", 401);

  const { id: conversationId } = await context.params;
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId: auth.user.id },
    },
  });
  if (!participant) return jsonError("Conversation not found", 404);

  const afterRaw = req.nextUrl.searchParams.get("after");
  const afterDate = afterRaw ? new Date(afterRaw) : null;
  const validAfter =
    afterDate && !Number.isNaN(afterDate.getTime()) ? afterDate : null;

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
      ...(validAfter ? { createdAt: { gt: validAfter } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  await prisma.conversationParticipant.update({
    where: { id: participant.id },
    data: { lastReadAt: new Date() },
  });

  const hydrated = await hydrateMessages(messages, auth.user.id);
  return NextResponse.json({ messages: hydrated });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const { id: conversationId } = await context.params;
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId: guard.auth.user.id },
    },
  });
  if (!participant) return jsonError("Conversation not found", 404);

  const parsed = await parseBody(req, sendMessageSchema);
  if (!parsed.ok) return parsed.response;

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        senderId: guard.auth.user.id,
        text: parsed.data.text ? sanitizePlainText(parsed.data.text) : null,
        mediaUrl: parsed.data.mediaUrl ?? null,
        sharedPostId: parsed.data.sharedPostId ?? null,
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    }),
  ]);

  const [hydrated] = await hydrateMessages([message], guard.auth.user.id);
  const peers = await prisma.conversationParticipant.findMany({
    where: { conversationId, userId: { not: guard.auth.user.id } },
    select: { userId: true },
  });
  await Promise.all(
    peers.map((p) =>
      publishUserEvent(p.userId, {
        type: "dm",
        conversationId,
        messageId: message.id,
      })
    )
  );
  return NextResponse.json({ message: hydrated }, { status: 201 });
}

const reactSchema = z.object({
  messageId: z.string().cuid(),
  reaction: z.string().max(10).nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const { id: conversationId } = await context.params;
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId: guard.auth.user.id },
    },
  });
  if (!participant) return jsonError("Conversation not found", 404);

  const parsed = await parseBody(req, reactSchema);
  if (!parsed.ok) return parsed.response;

  const updated = await prisma.message.updateMany({
    where: { id: parsed.data.messageId, conversationId },
    data: { reaction: parsed.data.reaction },
  });

  if (updated.count === 0) return jsonError("Message not found", 404);
  const peers = await prisma.conversationParticipant.findMany({
    where: { conversationId, userId: { not: guard.auth.user.id } },
    select: { userId: true },
  });
  await Promise.all(
    peers.map((p) =>
      publishUserEvent(p.userId, {
        type: "dm_reaction",
        conversationId,
        messageId: parsed.data.messageId,
        reaction: parsed.data.reaction,
      })
    )
  );
  return NextResponse.json({ ok: true });
}
