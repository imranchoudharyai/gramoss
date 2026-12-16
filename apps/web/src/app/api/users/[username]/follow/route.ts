import { NextRequest, NextResponse } from "next/server";
import { FollowStatus, prisma } from "@gramoss/db";
import { guardMutation, jsonError } from "@/lib/api-helpers";
import { emitNotification } from "@/lib/queries";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const { username } = await context.params;
  const target = await prisma.user.findUnique({
    where: { username: username.toLowerCase() },
  });
  if (!target) return jsonError("User not found", 404);
  if (target.id === guard.auth.user.id) {
    return jsonError("You cannot follow yourself", 400);
  }

  const blocked = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: guard.auth.user.id, blockedId: target.id },
        { blockerId: target.id, blockedId: guard.auth.user.id },
      ],
    },
  });
  if (blocked) return jsonError("Unable to follow this user", 403);

  const existing = await prisma.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId: guard.auth.user.id,
        followingId: target.id,
      },
    },
  });

  if (existing) {
    await prisma.follow.delete({ where: { id: existing.id } });
    return NextResponse.json({ isFollowing: false, followStatus: null });
  }

  const status = target.isPrivate ? FollowStatus.PENDING : FollowStatus.ACCEPTED;
  await prisma.follow.create({
    data: {
      followerId: guard.auth.user.id,
      followingId: target.id,
      status,
    },
  });

  await emitNotification({
    recipientId: target.id,
    actorId: guard.auth.user.id,
    type: status === FollowStatus.PENDING ? "FOLLOW_REQUEST" : "FOLLOW",
    message:
      status === FollowStatus.PENDING
        ? "requested to follow you."
        : "started following you.",
  });

  return NextResponse.json({
    isFollowing: status === FollowStatus.ACCEPTED,
    followStatus: status,
  });
}
