import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@gramoss/db";
import {
  createPostSchema,
  extractHashtags,
  extractMentions,
  sanitizePlainText,
} from "@gramoss/shared";
import { guardMutation, parseBody } from "@/lib/api-helpers";
import { POST_INCLUDE, hydratePosts } from "@/lib/queries";
import { publishUserEvent } from "@/lib/realtime";

export async function POST(req: NextRequest) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const parsed = await parseBody(req, createPostSchema);
  if (!parsed.ok) return parsed.response;

  const cleanCaption = sanitizePlainText(parsed.data.caption ?? "");
  const hashtags = extractHashtags(cleanCaption);
  const tagCandidates = Array.from(
    new Set([
      ...extractMentions(cleanCaption),
      ...(parsed.data.taggedUsernames ?? []).map((u) =>
        u.trim().replace(/^@/, "").toLowerCase()
      ),
    ])
  )
    .filter(Boolean)
    .slice(0, 20);

  let mentionRecipients: string[] = [];

  const post = await prisma.$transaction(async (tx) => {
    const created = await tx.post.create({
      data: {
        authorId: guard.auth.user.id,
        caption: cleanCaption,
        location: parsed.data.location ? sanitizePlainText(parsed.data.location) : null,
        aspectRatio: parsed.data.aspectRatio,
        isReel: parsed.data.isReel,
        audioName: parsed.data.audioName
          ? sanitizePlainText(parsed.data.audioName)
          : parsed.data.isReel
            ? `Original Audio · ${guard.auth.user.username}`
            : null,
        hideLikeAndViewCounts: parsed.data.hideLikeAndViewCounts,
        commentsDisabled: parsed.data.commentsDisabled,
        media: {
          create: parsed.data.media.map((m, idx) => ({
            url: m.url,
            thumbnailUrl: m.thumbnailUrl ?? null,
            type: m.type,
            width: m.width,
            height: m.height,
            filterName: m.filterName ?? null,
            altText: m.altText ?? null,
            order: idx,
          })),
        },
      },
      include: POST_INCLUDE,
    });

    for (const tagName of hashtags) {
      const tag = await tx.hashtag.upsert({
        where: { name: tagName },
        update: { postsCount: { increment: 1 } },
        create: { name: tagName, postsCount: 1 },
      });
      await tx.postHashtag.create({
        data: { postId: created.id, hashtagId: tag.id },
      });
    }

    if (tagCandidates.length > 0) {
      const matchedUsers = await tx.user.findMany({
        where: { username: { in: tagCandidates } },
        select: { id: true },
      });
      if (matchedUsers.length > 0) {
        await tx.postTag.createMany({
          data: matchedUsers.map((u) => ({ postId: created.id, userId: u.id })),
          skipDuplicates: true,
        });
        const notifyUsers = matchedUsers.filter((u) => u.id !== guard.auth.user.id);
        if (notifyUsers.length > 0) {
          mentionRecipients = notifyUsers.map((u) => u.id);
          await tx.notification.createMany({
            data: notifyUsers.map((u) => ({
              recipientId: u.id,
              actorId: guard.auth.user.id,
              type: "MENTION",
              postId: created.id,
              message: "tagged you in a post.",
            })),
          });
        }
      }
    }

    return created;
  });

  const [hydrated] = await hydratePosts([post], guard.auth.user.id);
  if (mentionRecipients.length > 0) {
    await Promise.all(
      mentionRecipients.map((uid) => publishUserEvent(uid, { type: "notification" }))
    );
  }
  return NextResponse.json({ post: hydrated }, { status: 201 });
}
