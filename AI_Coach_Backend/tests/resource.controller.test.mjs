import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  listResources,
  listBookmarks,
  listNotes,
} from "../src/controllers/resource.controller.js";
import { getOrCreateLearningState } from "../src/services/resource.service.js";
import ResourceLearningState from "../src/models/ResourceLearningState.js";
import Interview from "../src/models/Interview.js";

function createMockRes() {
  return {
    statusCode: 200,
    headersSent: false,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      this.headersSent = true;
      return this;
    },
  };
}

function mockEmptyCompletedInterviewsQuery() {
  const chain = {
    sort() { return this; },
    select() { return this; },
    populate() { return this; },
    lean: async () => [],
    then(resolve, reject) {
      return Promise.resolve([]).then(resolve, reject);
    },
  };
  return chain;
}

describe("resource.controller & resource.service regression suite", () => {
  const origFindOne = ResourceLearningState.findOne;
  const origCreate = ResourceLearningState.create;
  const origInterviewFind = Interview.find;

  afterEach(() => {
    ResourceLearningState.findOne = origFindOne;
    ResourceLearningState.create = origCreate;
    Interview.find = origInterviewFind;
  });

  it("listResources returns 200 with req.user.userId (authMiddleware shape) for an empty user dataset", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const emptyState = {
      userId,
      progress: [],
      bookmarks: [],
      notes: [],
      quizAttempts: [],
      tutorHistory: [],
    };

    ResourceLearningState.findOne = async () => null;
    ResourceLearningState.create = async (doc) => ({ ...emptyState, ...doc });
    Interview.find = () => mockEmptyCompletedInterviewsQuery();

    const req = {
      user: { userId },
      query: {},
    };
    const res = createMockRes();

    await listResources(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.resources));
    assert.ok(res.body.resources.length > 0);
    assert.equal(res.body.allResourcesCount, res.body.resources.length);
    assert.equal(res.body.featuredResource.isFoundational, true);
    assert.equal(res.body.summary.startedResourcesCount, 0);
    assert.equal(res.body.summary.bookmarksCount, 0);
    assert.equal(res.body.summary.notesCount, 0);
    assert.equal(res.body.streak, 0);
  });

  it("listResources returns 200 with empty resources array when filter matches nothing", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    ResourceLearningState.findOne = async () => ({
      userId,
      progress: [],
      bookmarks: [],
      notes: [],
      quizAttempts: [],
      tutorHistory: [],
    });
    Interview.find = () => mockEmptyCompletedInterviewsQuery();

    const req = {
      user: { userId },
      query: { category: "NonExistentCategory", search: "zzzz-no-match", tzOffset: "not-a-number" },
    };
    const res = createMockRes();

    await listResources(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.deepEqual(res.body.resources, []);
    assert.ok(res.body.allResourcesCount > 0);
  });

  it("listResources returns 200 with accurate progress and summary for populated learning state", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    ResourceLearningState.findOne = async () => ({
      userId,
      progress: [
        {
          resourceSlug: "data-structures-and-algorithms",
          completedChapterIds: ["dsa-ch-1"],
          completedTopicIds: [],
          completed: false,
          progressPercent: 10,
          lastVisitedChapterId: "dsa-ch-1",
          lastVisitedAt: new Date(),
        },
      ],
      bookmarks: [
        {
          bookmarkId: "bm-1",
          resourceSlug: "data-structures-and-algorithms",
          targetType: "resource",
          title: "DSA",
        },
      ],
      notes: [
        {
          noteId: "n-1",
          resourceSlug: "data-structures-and-algorithms",
          title: "Complexity",
          content: "Remember amortized O(1)",
        },
      ],
      quizAttempts: [{ attemptId: "qa-1" }],
      tutorHistory: [],
    });
    Interview.find = () => mockEmptyCompletedInterviewsQuery();

    const req = { user: { userId }, query: { category: "DSA" } };
    const res = createMockRes();

    await listResources(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.summary.startedResourcesCount, 1);
    assert.equal(res.body.summary.bookmarksCount, 1);
    assert.equal(res.body.summary.notesCount, 1);
    assert.equal(res.body.summary.quizzesTakenCount, 1);
    const dsa = res.body.resources.find((r) => r.slug === "data-structures-and-algorithms");
    assert.ok(dsa);
    assert.equal(dsa.bookmarked, true);
    assert.equal(dsa.started, true);
  });

  it("listResources returns 401 when authenticated userId is missing", async () => {
    const req = { user: {}, query: {} };
    const res = createMockRes();

    await listResources(req, res);

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.success, false);
  });

  it("getOrCreateLearningState rejects invalid ObjectId with 401 instead of 500 BSONError", async () => {
    await assert.rejects(
      () => getOrCreateLearningState("undefined"),
      (err) => err.statusCode === 401
    );
  });

  it("listResources propagates legitimate database errors as HTTP 500", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    ResourceLearningState.findOne = async () => {
      throw new Error("Simulated MongoDB outage");
    };
    Interview.find = () => mockEmptyCompletedInterviewsQuery();

    const req = { user: { userId }, query: {} };
    const res = createMockRes();

    await listResources(req, res);

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.success, false);
  });

  it("listBookmarks and listNotes work with req.user.userId", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    ResourceLearningState.findOne = async () => ({
      userId,
      progress: [],
      bookmarks: [{ bookmarkId: "b1", resourceSlug: "data-structures-and-algorithms", title: "DSA", createdAt: new Date() }],
      notes: [{ noteId: "n1", resourceSlug: "data-structures-and-algorithms", title: "Note", content: "Text", updatedAt: new Date() }],
      quizAttempts: [],
      tutorHistory: [],
    });

    const bmRes = createMockRes();
    await listBookmarks({ user: { userId }, query: {} }, bmRes);
    assert.equal(bmRes.statusCode, 200);
    assert.equal(bmRes.body.bookmarks.length, 1);

    const notesRes = createMockRes();
    await listNotes({ user: { userId }, query: {} }, notesRes);
    assert.equal(notesRes.statusCode, 200);
    assert.equal(notesRes.body.notes.length, 1);
  });
});
