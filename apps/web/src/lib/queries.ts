import { FollowStatus, NotificationType, Prisma, prisma } from "@gramoss/db";
import type { MessageDTO, PostDTO, StoryGroupDTO, UserSummary } from "@gramoss/shared";
import { publishUserEvent } from "./realtime";

export const USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  isVerified: true,
  isPrivate: true,
} as const;

export const POST_INCLUDE = {
  author: { select: USER_SUMMARY_SELECT },
  media: { orderBy: { order: "asc" as const } },
  comments: {
    where: { parentId: null },
    take: 2,
    orderBy: { createdAt: "desc" as const },
    include: {
      author: { select: USER_SUMMARY_SELECT },
    },
  },
} satisfies Prisma.PostInclude;

type PostWithRelations = Prisma.PostGetPayload<{ include: typeof POST_INCLUDE }>;

export function toUserSummary(
  u: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    isVerified: boolean;
    isPrivate: boolean;
  },
  followStatus?: "ACCEPTED" | "PENDING" | null
): UserSummary {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    isVerified: u.isVerified,
    isPrivate: u.isPrivate,
    isFollowing: followStatus === "ACCEPTED",
    followStatus: followStatus ?? null,
  };
}

export async function getBlockedUserIds(viewerId?: string | null): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const blocks = await prisma.block.findMany({
    where: {
      OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
    },
    select: { blockerId: true, blockedId: true },
  });
  const set = new Set<string>();
  for (const b of blocks) {
    if (b.blockerId !== viewerId) set.add(b.blockerId);
    if (b.blockedId !== viewerId) set.add(b.blockedId);
  }
  return set;
}

export async function getAcceptedFollowingIds(viewerId?: string | null): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const rows = await prisma.follow.findMany({
    where: { followerId: viewerId, status: FollowStatus.ACCEPTED },
    select: { followingId: true },
  });
  return new Set(rows.map((r) => r.followingId));
}

export async function getCloseFriendOwnerIds(viewerId?: string | null): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const rows = await prisma.closeFriend.findMany({
    where: { friendId: viewerId },
    select: { ownerId: true },
  });
  return new Set(rows.map((r) => r.ownerId));
}

export async function hydratePosts(
  posts: PostWithRelations[],
  viewerId?: string | null
): Promise<PostDTO[]> {
  if (posts.length === 0) return [];
  const postIds = posts.map((p) => p.id);

  const [likes, saves, reposts, following] = viewerId
    ? await Promise.all([
        prisma.like.findMany({
          where: { userId: viewerId, postId: { in: postIds } },
          select: { postId: true },
        }),
        prisma.savedPost.findMany({
          where: { userId: viewerId, postId: { in: postIds } },
          select: { postId: true },
        }),
        prisma.repost.findMany({
          where: { userId: viewerId, postId: { in: postIds } },
          select: { postId: true },
        }),
        getAcceptedFollowingIds(viewerId),
      ])
    : [[], [], [], new Set<string>()];

  const likedSet = new Set(likes.map((l) => l.postId));
  const savedSet = new Set(saves.map((s) => s.postId));
  const repostedSet = new Set(reposts.map((r) => r.postId));

  return posts.map((p) => ({
    id: p.id,
    author: toUserSummary(
      p.author,
      following.has(p.author.id) ? "ACCEPTED" : null
    ),
    caption: p.caption,
    location: p.location,
    aspectRatio: p.aspectRatio,
    isReel: p.isReel,
    audioName: p.audioName,
    hideLikeAndViewCounts: p.hideLikeAndViewCounts,
    commentsDisabled: p.commentsDisabled,
    likesCount: p.likesCount,
    commentsCount: p.commentsCount,
    repostsCount: p.repostsCount,
    viewsCount: p.viewsCount,
    isLiked: likedSet.has(p.id),
    isSaved: savedSet.has(p.id),
    isReposted: repostedSet.has(p.id),
    createdAt: p.createdAt.toISOString(),
    media: p.media.map((m) => ({
      id: m.id,
      url: m.url,
      thumbnailUrl: m.thumbnailUrl,
      type: m.type,
      width: m.width,
      height: m.height,
      filterName: m.filterName,
      altText: m.altText,
      order: m.order,
    })),
    previewComments: p.comments.map((c) => ({
      id: c.id,
      postId: c.postId,
      parentId: c.parentId,
      text: c.text,
      likesCount: c.likesCount,
      isLiked: false,
      createdAt: c.createdAt.toISOString(),
      author: toUserSummary(c.author),
    })),
  }));
}

export async function getActiveStoryGroups(viewerId?: string | null): Promise<StoryGroupDTO[]> {
  const [blocked, following, closeFriendOwners, mutedStoryRows] = await Promise.all([
    getBlockedUserIds(viewerId),
    getAcceptedFollowingIds(viewerId),
    getCloseFriendOwnerIds(viewerId),
    viewerId
      ? prisma.mute.findMany({
          where: { muterId: viewerId, muteStory: true },
          select: { mutedId: true },
        })
      : Promise.resolve([]),
  ]);
  const excluded = new Set([...blocked, ...mutedStoryRows.map((m) => m.mutedId)]);

  const stories = await prisma.story.findMany({
    where: {
      expiresAt: { gt: new Date() },
      authorId: { notIn: Array.from(excluded) },
      AND: [
        {
          OR: [
            { author: { isPrivate: false } },
            ...(viewerId
              ? [
                  { authorId: viewerId },
                  { authorId: { in: Array.from(following) } },
                ]
              : []),
          ],
        },
        {
          OR: [
            { closeFriends: false },
            ...(viewerId
              ? [
                  { authorId: viewerId },
                  { authorId: { in: Array.from(closeFriendOwners) } },
                ]
              : []),
          ],
        },
      ],
    },
    include: {
      author: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          isVerified: true,
          isPrivate: true,
        },
      },
      views: viewerId
        ? { where: { viewerId }, select: { id: true } }
        : false,
    },
    orderBy: { createdAt: "asc" },
  });

  const groups = new Map<string, StoryGroupDTO>();
  for (const s of stories) {
    const isViewed = Array.isArray(s.views) ? s.views.length > 0 : false;
    const item = {
      id: s.id,
      mediaUrl: s.mediaUrl,
      mediaType: s.mediaType,
      caption: s.caption,
      closeFriends: s.closeFriends,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      isViewed,
      viewsCount: s.viewsCount,
    };

    const existing = groups.get(s.authorId);
    if (existing) {
      existing.stories.push(item);
      if (!isViewed) existing.hasUnviewed = true;
    } else {
      groups.set(s.authorId, {
        author: toUserSummary(s.author),
        hasUnviewed: !isViewed,
        stories: [item],
      });
    }
  }

  return Array.from(groups.values());
}

/**
 * Maps raw Message records to MessageDTOs with hydrated sharedPost previews.
 */
export async function hydrateMessages(
  messages: Array<{
    id: string;
    conversationId: string;
    senderId: string;
    text: string | null;
    mediaUrl: string | null;
    sharedPostId: string | null;
    reaction: string | null;
    createdAt: Date;
  }>,
  viewerId: string
): Promise<MessageDTO[]> {
  const sharedIds = Array.from(
    new Set(messages.map((m) => m.sharedPostId).filter((id): id is string => Boolean(id)))
  );

  const postMap = new Map<string, PostDTO>();
  if (sharedIds.length > 0) {
    const rawPosts = await prisma.post.findMany({
      where: { id: { in: sharedIds } },
      include: POST_INCLUDE,
    });
    const hydrated = await hydratePosts(rawPosts, viewerId);
    for (const p of hydrated) postMap.set(p.id, p);
  }

  return messages.map((m) => ({
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    text: m.text,
    mediaUrl: m.mediaUrl,
    sharedPostId: m.sharedPostId,
    sharedPost: m.sharedPostId ? (postMap.get(m.sharedPostId) ?? null) : null,
    reaction: m.reaction,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function emitNotification(data: {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  postId?: string;
  commentId?: string;
  message: string;
}) {
  const created = await prisma.notification.create({ data });
  await publishUserEvent(data.recipientId, { type: "notification" });
  return created;
}
