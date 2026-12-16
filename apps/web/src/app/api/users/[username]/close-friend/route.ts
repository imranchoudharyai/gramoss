import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@gramoss/db";
import { guardMutation, jsonError } from "@/lib/api-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const { username } = await context.params;
  const target = await prisma.user.findUnique({
    where: { username: username.toLowerCase().replace(/^@/, "") },
    select: { id: true },
  });
  if (!target) return jsonError("User not found", 404);
  if (target.id === guard.auth.user.id) {
    return jsonError("Cannot add yourself to Close Friends", 400);
  }

  const existing = await prisma.closeFriend.findUnique({
    where: {
      ownerId_friendId: {
        ownerId: guard.auth.user.id,
        friendId: target.id,
      },
    },
  });

  if (existing) {
    await prisma.closeFriend.delete({ where: { id: existing.id } });
    return NextResponse.json({ isCloseFriend: false });
  }

  await prisma.closeFriend.create({
    data: {
      ownerId: guard.auth.user.id,
      friendId: target.id,
    },
  });

  return NextResponse.json({ isCloseFriend: true });
}
