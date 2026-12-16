import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FollowStatus, prisma } from "@gramoss/db";
import { guardMutation, jsonError, parseBody } from "@/lib/api-helpers";
import { emitNotification, toUserSummary } from "@/lib/queries";
import { getAuthContext } from "@/lib/security/session";

export async function GET(req: NextRequest) {
  const auth = await getAuthContext(req);
  if (!auth) return jsonError("Authentication required", 401);

  const notifications = await prisma.notification.findMany({
    where: { recipientId: auth.user.id },
    include: {
      actor: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          isVerified: true,
          isPrivate: true,
        },
      },
      post: {
        include: { media: { take: 1, orderBy: { order: "asc" } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return NextResponse.json({
    notifications: notifications.map((n) => ({
      id: n.id,
      type: n.type,
      actor: toUserSummary(n.actor),
      postId: n.postId,
      postThumbnailUrl: n.post?.media[0]?.url ?? null,
      message: n.message,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
  });
}

const actionSchema = z.object({
  action: z.enum(["MARK_ALL_READ", "APPROVE_FOLLOW", "DECLINE_FOLLOW"]),
  actorId: z.string().cuid().optional(),
  notificationId: z.string().cuid().optional(),
});

export async function POST(req: NextRequest) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const parsed = await parseBody(req, actionSchema);
  if (!parsed.ok) return parsed.response;

  if (parsed.data.action === "MARK_ALL_READ") {
    await prisma.notification.updateMany({
      where: { recipientId: guard.auth.user.id, isRead: false },
      data: { isRead: true },
    });
    return NextResponse.json({ ok: true });
  }

  if (!parsed.data.actorId) {
    return jsonError("actorId is required", 400);
  }

  if (parsed.data.action === "APPROVE_FOLLOW") {
    await prisma.follow.updateMany({
      where: {
        followerId: parsed.data.actorId,
        followingId: guard.auth.user.id,
        status: FollowStatus.PENDING,
      },
      data: { status: FollowStatus.ACCEPTED },
    });
    await emitNotification({
      recipientId: parsed.data.actorId,
      actorId: guard.auth.user.id,
      type: "FOLLOW_ACCEPTED",
      message: "accepted your follow request.",
    });
  } else {
    await prisma.follow.deleteMany({
      where: {
        followerId: parsed.data.actorId,
        followingId: guard.auth.user.id,
        status: FollowStatus.PENDING,
      },
    });
  }

  if (parsed.data.notificationId) {
    await prisma.notification.deleteMany({
      where: { id: parsed.data.notificationId, recipientId: guard.auth.user.id },
    });
  }

  return NextResponse.json({ ok: true });
}
