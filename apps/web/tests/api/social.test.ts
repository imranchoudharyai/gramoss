import { describe, it } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

async function apiJson<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

async function signupUser(prefix: string) {
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const username = `${prefix}_${suffix}`.slice(0, 28).toLowerCase();
  const res = await apiJson<{
    user: { id: string; username: string };
    accessToken: string;
  }>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({
      email: `${username}@example.com`,
      username,
      displayName: `Test ${prefix}`,
      password: "Password123!",
    }),
  });
  assert.equal(res.status, 201, `Signup failed for ${username}`);
  return { username, userId: res.data.user.id, token: res.data.accessToken };
}

describe("GramOSS API integration suite", () => {
  it("runs auth, post tagging, reposts, notes, highlights, mute, and DM flows", async () => {
    // 1. Health check
    const health = await apiJson<{ ok: boolean; database: string }>("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.database, "connected");

    // 2. Sign up two users with Bearer tokens (mobile/API parity path)
    const userA = await signupUser("alice");
    const userB = await signupUser("bob");

    const meA = await apiJson<{ user: { username: string } | null }>("/api/auth/me", {
      token: userA.token,
    });
    assert.equal(meA.status, 200);
    assert.equal(meA.data.user?.username, userA.username);

    // 3. Post creation + PostTag via taggedUsernames
    const createPost = await apiJson<{ post: { id: string; repostsCount: number } }>(
      "/api/posts",
      {
        method: "POST",
        token: userA.token,
        body: JSON.stringify({
          caption: `Integration shot #sunset`,
          taggedUsernames: [userB.username],
          media: [{ url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800", type: "IMAGE" }],
        }),
      }
    );
    assert.equal(createPost.status, 201);
    const postId = createPost.data.post.id;

    const profB = await apiJson<{
      taggedPosts: Array<{ id: string }>;
    }>(`/api/users/${userB.username}`, { token: userB.token });
    assert.equal(profB.status, 200);
    assert.ok(
      profB.data.taggedPosts.some((p) => p.id === postId),
      "Tagged user profile should include tagged post"
    );

    // 4. Repost toggle + profile repostedPosts
    const repostOn = await apiJson<{ isReposted: boolean; repostsCount: number }>(
      `/api/posts/${postId}/repost`,
      { method: "POST", token: userB.token }
    );
    assert.equal(repostOn.status, 200);
    assert.equal(repostOn.data.isReposted, true);
    assert.equal(repostOn.data.repostsCount, 1);

    const profBAfterRepost = await apiJson<{ repostedPosts: Array<{ id: string }> }>(
      `/api/users/${userB.username}`,
      { token: userB.token }
    );
    assert.ok(profBAfterRepost.data.repostedPosts.some((p) => p.id === postId));

    const repostOff = await apiJson<{ isReposted: boolean; repostsCount: number }>(
      `/api/posts/${postId}/repost`,
      { method: "POST", token: userB.token }
    );
    assert.equal(repostOff.data.isReposted, false);
    assert.equal(repostOff.data.repostsCount, 0);

    // 5. 24h Notes CRUD
    const noteSet = await apiJson<{ note: { text: string } }>("/api/notes", {
      method: "POST",
      token: userA.token,
      body: JSON.stringify({ text: "API note integration check" }),
    });
    assert.equal(noteSet.status, 200);
    assert.equal(noteSet.data.note.text, "API note integration check");

    const notesGet = await apiJson<{ notes: Array<{ text: string; userId: string }> }>(
      "/api/notes",
      { token: userA.token }
    );
    assert.ok(notesGet.data.notes.some((n) => n.text === "API note integration check"));

    const noteDel = await apiJson<{ ok: boolean }>("/api/notes", {
      method: "DELETE",
      token: userA.token,
    });
    assert.equal(noteDel.status, 200);
    assert.equal(noteDel.data.ok, true);

    // 6. Story + Highlight lifecycle
    const storyRes = await apiJson<{ story: { id: string } }>("/api/stories", {
      method: "POST",
      token: userA.token,
      body: JSON.stringify({
        mediaUrl: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800",
        mediaType: "IMAGE",
        caption: "Story item",
      }),
    });
    assert.equal(storyRes.status, 201);

    const hlCreate = await apiJson<{ highlight: { id: string; title: string } }>(
      "/api/highlights",
      {
        method: "POST",
        token: userA.token,
        body: JSON.stringify({
          title: "Trips",
          storyIds: [storyRes.data.story.id],
        }),
      }
    );
    assert.equal(hlCreate.status, 201);
    assert.equal(hlCreate.data.highlight.title, "Trips");

    const hlDel = await apiJson<{ ok: boolean }>(
      `/api/highlights/${hlCreate.data.highlight.id}`,
      { method: "DELETE", token: userA.token }
    );
    assert.equal(hlDel.status, 200);

    // 7. Mute toggle & list
    const muteOn = await apiJson<{ isMuted: boolean }>(`/api/users/${userB.username}/mute`, {
      method: "POST",
      token: userA.token,
    });
    assert.equal(muteOn.status, 200);
    assert.equal(muteOn.data.isMuted, true);

    const mutedList = await apiJson<{ mutedUsers: Array<{ username: string }> }>(
      "/api/users/muted",
      { token: userA.token }
    );
    assert.ok(mutedList.data.mutedUsers.some((u) => u.username === userB.username));

    const muteOff = await apiJson<{ isMuted: boolean }>(`/api/users/${userB.username}/mute`, {
      method: "POST",
      token: userA.token,
    });
    assert.equal(muteOff.data.isMuted, false);

    // 8. Direct Messaging + Share-to-DM + ?after= incremental polling
    const convoRes = await apiJson<{ conversationId: string }>(
      "/api/direct/conversations",
      {
        method: "POST",
        token: userA.token,
        body: JSON.stringify({ recipientUsername: userB.username }),
      }
    );
    assert.ok(convoRes.status === 200 || convoRes.status === 201);
    const convoId = convoRes.data.conversationId;

    const sharedMsg = await apiJson<{
      message: { id: string; createdAt: string; sharedPost?: { id: string } | null };
    }>(`/api/direct/conversations/${convoId}/messages`, {
      method: "POST",
      token: userA.token,
      body: JSON.stringify({ sharedPostId: postId }),
    });
    assert.equal(sharedMsg.status, 201);
    assert.equal(sharedMsg.data.message.sharedPost?.id, postId);

    const followUpMsg = await apiJson<{ message: { id: string; text: string } }>(
      `/api/direct/conversations/${convoId}/messages`,
      {
        method: "POST",
        token: userA.token,
        body: JSON.stringify({ text: "Check this photo" }),
      }
    );
    assert.equal(followUpMsg.status, 201);

    const afterPoll = await apiJson<{ messages: Array<{ id: string; text: string }> }>(
      `/api/direct/conversations/${convoId}/messages?after=${encodeURIComponent(
        sharedMsg.data.message.createdAt
      )}`,
      { token: userA.token }
    );
    assert.equal(afterPoll.status, 200);
    assert.equal(afterPoll.data.messages.length, 1);
    assert.equal(afterPoll.data.messages[0]?.id, followUpMsg.data.message.id);

    // 9. Close Friends story filtering
    const cfStoryRes = await apiJson<{ story: { id: string } }>("/api/stories", {
      method: "POST",
      token: userA.token,
      body: JSON.stringify({
        mediaUrl: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800",
        mediaType: "IMAGE",
        caption: "CF Secret",
        closeFriends: true,
      }),
    });
    assert.equal(cfStoryRes.status, 201);

    const storiesBeforeCf = await apiJson<{
      stories: Array<{ author: { username: string }; stories: Array<{ id: string }> }>;
    }>("/api/stories", { token: userB.token });
    const aGroupBefore = storiesBeforeCf.data.stories.find(
      (g) => g.author.username === userA.username
    );
    assert.equal(
      aGroupBefore?.stories.some((s) => s.id === cfStoryRes.data.story.id) ?? false,
      false,
      "Non-close-friend should not see closeFriends story"
    );

    const addCf = await apiJson<{ isCloseFriend: boolean }>(
      `/api/users/${userB.username}/close-friend`,
      { method: "POST", token: userA.token }
    );
    assert.equal(addCf.status, 200);
    assert.equal(addCf.data.isCloseFriend, true);

    const storiesAfterCf = await apiJson<{
      stories: Array<{ author: { username: string }; stories: Array<{ id: string }> }>;
    }>("/api/stories", { token: userB.token });
    const aGroupAfter = storiesAfterCf.data.stories.find(
      (g) => g.author.username === userA.username
    );
    assert.equal(
      aGroupAfter?.stories.some((s) => s.id === cfStoryRes.data.story.id) ?? false,
      true,
      "Close friend should see closeFriends story"
    );

    // 10. SSE /api/events stream handshake
    const controller = new AbortController();
    const sseRes = await fetch(`${BASE}/api/events`, {
      headers: { Authorization: `Bearer ${userA.token}` },
      signal: controller.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get("content-type") || "", /text\/event-stream/);
    const reader = sseRes.body?.getReader();
    const firstChunk = await reader?.read();
    const decoded = new TextDecoder().decode(firstChunk?.value);
    assert.match(decoded, /event: ready/);
    controller.abort();
  });
});
