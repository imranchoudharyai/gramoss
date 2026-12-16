import { NextRequest, NextResponse } from "next/server";
import { FollowStatus, prisma } from "@gramoss/db";
import { jsonError } from "@/lib/api-helpers";
import { USER_SUMMARY_SELECT, toUserSummary } from "@/lib/queries";
import { getAuthContext } from "@/lib/security/session";

export async function GET(req: NextRequest) {
  const auth = await getAuthContext(req);
  if (!auth) return jsonError("Authentication required", 401);

  const [closeFriendRows, followerRows] = await Promise.all([
    prisma.closeFriend.findMany({
      where: { ownerId: auth.user.id },
      include: { friend: { select: USER_SUMMARY_SELECT } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.follow.findMany({
      where: { followingId: auth.user.id, status: FollowStatus.ACCEPTED },
      include: { follower: { select: USER_SUMMARY_SELECT } },
      take: 30,
    }),
  ]);

  const closeFriendIds = new Set(closeFriendRows.map((c) => c.friendId));
  const candidates = followerRows
    .map((f) => f.follower)
    .filter((u) => !closeFriendIds.has(u.id));

  return NextResponse.json({
    closeFriends: closeFriendRows.map((c) => toUserSummary(c.friend)),
    candidates: candidates.map((u) => toUserSummary(u)),
  });
}
