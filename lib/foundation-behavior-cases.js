// Server-only boundary cases. These are inputs, never answer/source templates.
export const foundationBehaviorCases = {
  "safe-text": ['<crew & "friends">', "&&<>'\"", "Plain text", "", "é & crew"],
  "created-response": [{ id: "tent 1" }, { id: "a/b?x=1" }, { id: "é" }],
  "media-type": [
    "application/json",
    " Application/JSON ; charset=utf-8",
    "text/plain",
    "",
    null,
  ],
  "owner-header": [
    "crew-a",
    "  crew-b  ",
    "a,b",
    "",
    null,
    "x".repeat(80),
    "x".repeat(81),
  ],
  "method-contract": ["GET", "POST", "DELETE", "PATCH", "get"],
  "error-envelope": [
    { code: "INVALID", message: "Check title", fields: { title: "Required" } },
    { code: "OFFLINE", message: "Try again" },
  ],
  "owner-filter": [
    {
      ownerId: "a",
      rows: [
        { id: 1, ownerId: "a" },
        { id: 2, ownerId: "b" },
        { id: 3, ownerId: "a" },
      ],
    },
    { ownerId: "b", rows: [] },
  ],
  "insert-snapshot": [
    { rows: [], record: { id: 1, tags: ["tent"] } },
    { rows: [{ id: 1 }], record: { id: 2, details: { ready: true } } },
  ],
  "schema-defaults": [
    {},
    { archived: false, status: "" },
    { archived: true, status: "closed", title: "Tent" },
    { archived: null, status: null },
    { id: 7, extra: { a: 1 } },
  ],
  projection: [
    { id: "a", title: "Tent", status: "open", secret: "hidden" },
    { id: 0, title: "", status: false, ownerId: "b" },
  ],
  "schema-types": [
    { title: "Tent", quantity: 0 },
    { title: "Water", quantity: 1 },
    { title: "", quantity: 2 },
    { quantity: 3 },
    { title: "Rope", quantity: -1 },
    { title: "Tent", quantity: 5 },
  ],
  "request-encoding": [
    { title: "Tent", quantity: "2" },
    { title: "Water", quantity: "0" },
    { title: 'é "camp"', quantity: 3 },
  ],
  "response-contract": [
    { ok: true, body: { items: [] } },
    { ok: true, body: { records: [{ id: 1 }] } },
    { ok: false, body: { records: [1] } },
    { ok: true, body: null },
  ],
  "retry-policy": ["GET", "POST", "PUT"].flatMap((method) =>
    [200, 429, 503].flatMap((status) =>
      [0, 1, 2].map((attempt) => ({ method, status, attempt })),
    ),
  ),
  "search-order": [
    { responseId: 1, latestId: 2, incoming: ["old"], existing: ["new"] },
    { responseId: 3, latestId: 3, incoming: ["fresh"], existing: [] },
  ],
  "owner-propagation": [
    { headers: { Accept: "application/json" }, ownerId: "crew-a" },
    { headers: { "x-owner-id": "old", other: "keep" }, ownerId: "crew-b" },
  ],
  "node-file": [{}],
  "node-environment": [
    "99999",
    "1024",
    "65535",
    "1023",
    "65536",
    "3000.5",
    "abc",
    "",
    null,
  ],
  "node-modules": [" Tent ", "Water", "  ", "é camp"],
  "node-async": [[3, 1, 2], [], [0, -2, 4.5]],
  "node-events": [{}],
  "query-pagination": [
    { page: "2", limit: "10" },
    { page: "0", limit: "0" },
    { page: "-4", limit: "-1" },
    { page: "3", limit: "99" },
    { page: "bad", limit: "bad" },
    {},
  ],
  "not-found": [
    { ownerId: "a", record: { id: 1, ownerId: "a" } },
    { ownerId: "a", record: { id: 1, ownerId: "b" } },
    { ownerId: "a", record: null },
  ],
  "no-content": [{ deleted: true }, { deleted: false }],
  "cache-control": [{ private: true }, { private: false }, {}],
  "retry-after": [
    { now: 1000, resetAt: 2501 },
    { now: 1000, resetAt: 1000 },
    { now: 3000, resetAt: 1000 },
    { now: 0, resetAt: 1000 },
  ],
  "compound-unique": [
    { ownerId: "a", title: " Tent " },
    { ownerId: "a", title: "TENT" },
    { ownerId: "b", title: "Tent" },
    { ownerId: "a,b", title: "c" },
  ],
  "timestamp-history": [
    { record: { createdAt: 100, title: "Tent" }, now: 200 },
    { record: { title: "Water" }, now: 300 },
    { record: { createdAt: 0, updatedAt: 4 }, now: 10 },
  ],
  "connection-uri": [
    "mongodb://localhost:27017/vow_practice_camp",
    "mongodb+srv://practice.example/vow_practice_test?retryWrites=true",
    "mongodb://localhost/production",
    "https://example.com/vow_practice_test",
    "",
  ],
  "storage-update": [
    {
      ownerId: "a",
      id: 1,
      patch: { title: "New" },
      rows: [
        { id: 1, ownerId: "a", title: "Old" },
        { id: 2, ownerId: "b" },
      ],
    },
    {
      ownerId: "b",
      id: 1,
      patch: { title: "Blocked" },
      rows: [{ id: 1, ownerId: "a", title: "Old" }],
    },
    { ownerId: "a", id: 9, patch: { title: "None" }, rows: [] },
  ],
  "aggregate-stock": [
    {
      ownerId: "a",
      rows: [
        { ownerId: "a", quantity: 2 },
        { ownerId: "b", quantity: 8 },
        { ownerId: "a", quantity: 3, archived: true },
        { ownerId: "a", quantity: 4 },
      ],
    },
    { ownerId: "a", rows: [] },
  ],
};

export const expressBehaviorCases = {
  "express-params": [
    { method: "GET", path: "/case/Crew" },
    { method: "GET", path: "/case/%20Water%20" },
  ],
  "express-json": [
    { method: "POST", path: "/case", body: { title: " Tent " } },
    { method: "POST", path: "/case", body: { title: "" } },
    { method: "POST", path: "/case", body: { title: "Water" } },
  ],
  "express-middleware": [
    { method: "GET", path: "/case" },
    { method: "GET", path: "/case", headers: { "x-owner-id": "crew-a" } },
  ],
  "express-query": [
    { method: "GET", path: "/case?q=water" },
    { method: "GET", path: "/case?q=TeN" },
    { method: "GET", path: "/case?q=none" },
    { method: "GET", path: "/case" },
  ],
  "express-errors": [{ method: "GET", path: "/case" }],
};
