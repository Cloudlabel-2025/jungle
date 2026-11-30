// Server-only authored behaviour contracts. These sources are never sent as hints.
// Every entry has its own objective, implementation and regression examples.
const task = (id, role, title, goal, body, args, expected) => ({
  id,
  role,
  title,
  goal,
  body,
  args,
  expected,
  file: `missions/${role.toLowerCase()}/${id}.js`,
});
export const individualCatalog = [
  task(
    "accessible-name",
    "FRONTEND",
    "Name every control",
    "Derive an accessible name without losing an explicit label.",
    String.raw`const explicit = String(input.label || '').trim();
const fallback = String(input.text || '').trim();
return explicit || fallback || 'Unnamed control';`,
    [{ label: "  Save  ", text: "Icon" }],
    "Save",
  ),
  task(
    "keyboard-navigation",
    "FRONTEND",
    "Navigate the crew list",
    "Move keyboard focus safely at both ends of a list.",
    String.raw`const count = Math.max(1, input.count);
const direction = input.key === 'ArrowUp' ? -1 : input.key === 'ArrowDown' ? 1 : 0;
return (input.index + direction + count) % count;`,
    [{ count: 4, index: 0, key: "ArrowUp" }],
    3,
  ),
  task(
    "safe-text",
    "FRONTEND",
    "Render untrusted names",
    "Escape markup before displaying a record name.",
    String.raw`const value = String(input);
const escaped = value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
return escaped;`,
    ['<crew & "friends">'],
    "&lt;crew &amp; &quot;friends&quot;&gt;",
  ),
  task(
    "responsive-grid",
    "FRONTEND",
    "Resize the equipment grid",
    "Choose columns at the two Bootstrap breakpoints.",
    String.raw`const width = Math.max(0, Number(input));
const columns = width >= 992 ? 3 : width >= 576 ? 2 : 1;
return {columns, className: 'row-cols-' + columns};`,
    [800],
    { columns: 2, className: "row-cols-2" },
  ),
  task(
    "empty-state",
    "FRONTEND",
    "Explain an empty search",
    "Distinguish an empty camp from a search with no matches.",
    String.raw`const total = input.total;
const message = total === 0 ? 'No records yet' : input.matches === 0 ? 'No matching records' : '';
return {visible: input.matches === 0, message};`,
    [{ total: 5, matches: 0 }],
    { visible: true, message: "No matching records" },
  ),
  task(
    "sort-records",
    "FRONTEND",
    "Sort without moving saved data",
    "Sort titles naturally without mutating the source array.",
    String.raw`const copy = input.slice();
copy.sort((a,b) => a.title.localeCompare(b.title, 'en', {numeric:true}));
return copy;`,
    [[{ title: "Item 10" }, { title: "Item 2" }]],
    [{ title: "Item 2" }, { title: "Item 10" }],
  ),
  task(
    "page-controls",
    "FRONTEND",
    "Keep pagination in bounds",
    "Calculate the visible page and navigation states.",
    String.raw`const pages = Math.max(1, Math.ceil(input.total / input.size));
const page = Math.min(pages, Math.max(1, input.page));
return {page, pages, previous:page > 1, next:page < pages};`,
    [{ total: 12, size: 5, page: 9 }],
    { page: 3, pages: 3, previous: true, next: false },
  ),
  task(
    "submit-state",
    "FRONTEND",
    "Prevent duplicate clicks",
    "Disable submission only while a valid request is running.",
    String.raw`const pending = input.pending === true;
const disabled = pending || !input.valid;
return {disabled, label:pending ? 'Saving…' : 'Save record'};`,
    [{ pending: true, valid: true }],
    { disabled: true, label: "Saving…" },
  ),
  task(
    "error-focus",
    "FRONTEND",
    "Guide keyboard users to errors",
    "Focus the first invalid field in the original form order.",
    String.raw`const fields = input.filter(field => field.invalid);
const first = fields[0];
return first ? {focus:first.id, announce:first.message} : null;`,
    [
      [
        { id: "title", invalid: false },
        { id: "quantity", invalid: true, message: "Enter a whole number" },
      ],
    ],
    { focus: "quantity", announce: "Enter a whole number" },
  ),
  task(
    "status-announcement",
    "FRONTEND",
    "Announce background updates",
    "Select live-region urgency without repeatedly announcing progress.",
    String.raw`const error = input.state === 'error';
const message = input.state === 'loading' ? '' : String(input.message || '');
return {role:error ? 'alert' : 'status', live:error ? 'assertive' : 'polite', message};`,
    [{ state: "loading", message: "Loading" }],
    { role: "status", live: "polite", message: "" },
  ),
  task(
    "normalize-title",
    "BACKEND",
    "Normalize incoming titles",
    "Trim and collapse accidental spaces before storage.",
    String.raw`const raw = typeof input === 'string' ? input : '';
const title = raw.trim().replace(/\s+/g, ' ');
return title;`,
    ["  Rescue   supplies  "],
    "Rescue supplies",
  ),
  task(
    "integer-boundary",
    "BACKEND",
    "Validate whole-number quantities",
    "Reject fractional and out-of-range quantities.",
    String.raw`const value = Number(input.value);
const valid = input.value !== '' && Number.isInteger(value) && value >= input.min && value <= input.max;
return valid ? {ok:true,value} : {ok:false};`,
    [{ value: "2.5", min: 1, max: 10 }],
    { ok: false },
  ),
  task(
    "patch-allowlist",
    "BACKEND",
    "Protect update fields",
    "Accept editable fields without copying ownership or internal data.",
    String.raw`const allowed = ['title','quantity','status'];
const entries = Object.entries(input).filter(([key]) => allowed.includes(key));
return Object.fromEntries(entries);`,
    [{ title: "Tent", ownerId: "other", admin: true }],
    { title: "Tent" },
  ),
  task(
    "duplicate-conflict",
    "BACKEND",
    "Reject duplicate camp labels",
    "Detect a duplicate within its owner while ignoring the edited record.",
    String.raw`const title = input.title.trim().toLowerCase();
const found = input.records.some(row => row.ownerId === input.ownerId && row.id !== input.id && row.title.toLowerCase() === title);
return {conflict:found, status:found ? 409 : 200};`,
    [
      {
        title: " TENT ",
        ownerId: "a",
        id: "new",
        records: [{ id: "old", ownerId: "a", title: "Tent" }],
      },
    ],
    { conflict: true, status: 409 },
  ),
  task(
    "status-transition",
    "BACKEND",
    "Enforce rescue transitions",
    "Allow only the next legal rescue state.",
    String.raw`const allowed = {open:['assigned','cancelled'],assigned:['done','cancelled'],done:[],cancelled:[]};
const ok = (allowed[input.from] || []).includes(input.to);
return {ok, state:ok ? input.to : input.from};`,
    [{ from: "done", to: "open" }],
    { ok: false, state: "done" },
  ),
  task(
    "request-budget",
    "BACKEND",
    "Bound incoming batches",
    "Limit batch size before processing individual records.",
    String.raw`const count = Array.isArray(input) ? input.length : -1;
const valid = count >= 1 && count <= 20;
return {ok:valid, count:valid ? count : 0};`,
    [Array.from({ length: 21 }, () => 1)],
    { ok: false, count: 0 },
  ),
  task(
    "redact-errors",
    "BACKEND",
    "Hide internal errors",
    "Return a useful message without exposing server internals.",
    String.raw`const known = input.code === 'VALIDATION';
const message = known ? String(input.message) : 'The request could not be completed';
return {status:known ? 400 : 500,message};`,
    [{ code: "INTERNAL", message: "mongodb://secret" }],
    { status: 500, message: "The request could not be completed" },
  ),
  task(
    "archive-rule",
    "BACKEND",
    "Protect archived equipment",
    "Block changes to an archived record.",
    String.raw`const archived = input.record.archived === true;
const editable = !archived && input.ownerId === input.record.ownerId;
return {editable, reason:archived ? 'Archived record' : editable ? '' : 'Not found'};`,
    [{ ownerId: "a", record: { ownerId: "a", archived: true } }],
    { editable: false, reason: "Archived record" },
  ),
  task(
    "optimistic-version",
    "BACKEND",
    "Detect stale updates",
    "Reject an update made against an older record version.",
    String.raw`const matches = Number.isInteger(input.version) && input.version === input.current;
const next = matches ? input.current + 1 : input.current;
return {ok:matches, version:next, status:matches ? 200 : 409};`,
    [{ version: 2, current: 3 }],
    { ok: false, version: 3, status: 409 },
  ),
  task(
    "batch-atomicity",
    "BACKEND",
    "Validate before bulk work",
    "Reject the entire batch when one item is invalid.",
    String.raw`const invalid = input.findIndex(row => !row.title || !Number.isInteger(row.quantity));
const ok = invalid === -1;
return {ok, accepted:ok ? input.length : 0, invalid};`,
    [
      [
        { title: "A", quantity: 1 },
        { title: "B", quantity: 1.5 },
      ],
    ],
    { ok: false, accepted: 0, invalid: 1 },
  ),
  task(
    "created-response",
    "API",
    "Return a creation receipt",
    "Use the created status and a location for the new resource.",
    String.raw`const location = '/records/' + encodeURIComponent(input.id);
const headers = {Location:location};
return {status:201,headers,body:{id:input.id}};`,
    [{ id: "tent 1" }],
    {
      status: 201,
      headers: { Location: "/records/tent%201" },
      body: { id: "tent 1" },
    },
  ),
  task(
    "method-contract",
    "API",
    "Report allowed methods",
    "Give unsupported methods an explicit Allow header.",
    String.raw`const allowed = ['GET','POST'];
const ok = allowed.includes(input);
return {status:ok ? 200 : 405,headers:ok ? {} : {Allow:allowed.join(', ')}};`,
    ["DELETE"],
    { status: 405, headers: { Allow: "GET, POST" } },
  ),
  task(
    "media-type",
    "API",
    "Require JSON requests",
    "Recognize JSON content types including charset parameters.",
    String.raw`const type = String(input || '').split(';')[0].trim().toLowerCase();
const ok = type === 'application/json';
return {ok,status:ok ? 200 : 415};`,
    ["application/json; charset=utf-8"],
    { ok: true, status: 200 },
  ),
  task(
    "query-pagination",
    "API",
    "Parse bounded query pages",
    "Clamp URL pagination independently of the screen.",
    String.raw`const page = Math.max(1, parseInt(input.page,10) || 1);
const limit = Math.min(50, Math.max(1, parseInt(input.limit,10) || 10));
return {page,limit,offset:(page-1)*limit};`,
    [{ page: "-2", limit: "999" }],
    { page: 1, limit: 50, offset: 0 },
  ),
  task(
    "owner-header",
    "API",
    "Require a single owner header",
    "Reject missing or multi-value owner identities.",
    String.raw`const owner = typeof input === 'string' ? input.trim() : '';
const ok = owner.length > 0 && owner.length <= 80 && !owner.includes(',');
return {ok,status:ok ? 200 : 401,owner:ok ? owner : null};`,
    ["a,b"],
    { ok: false, status: 401, owner: null },
  ),
  task(
    "not-found",
    "API",
    "Keep private records indistinguishable",
    "Return the same missing response for absent and foreign records.",
    String.raw`const visible = input.record && input.record.ownerId === input.ownerId;
const status = visible ? 200 : 404;
return {status,body:visible ? input.record : {error:'Not found'}};`,
    [{ ownerId: "a", record: { id: "x", ownerId: "b" } }],
    { status: 404, body: { error: "Not found" } },
  ),
  task(
    "no-content",
    "API",
    "Finish successful deletion",
    "Send no response body with a 204 deletion response.",
    String.raw`const status = input.deleted ? 204 : 404;
const body = input.deleted ? null : {error:'Not found'};
return {status,body};`,
    [{ deleted: true }],
    { status: 204, body: null },
  ),
  task(
    "cache-control",
    "API",
    "Prevent private response caching",
    "Mark owner-specific responses as private and uncached.",
    String.raw`const privateData = input.private === true;
const value = privateData ? 'private, no-store' : 'public, max-age=60';
return {'Cache-Control':value};`,
    [{ private: true }],
    { "Cache-Control": "private, no-store" },
  ),
  task(
    "retry-after",
    "API",
    "Explain rate limiting",
    "Round a retry delay up and never send a negative delay.",
    String.raw`const seconds = Math.max(1, Math.ceil((input.resetAt-input.now)/1000));
const headers = {'Retry-After':String(seconds)};
return {status:429,headers};`,
    [{ now: 1000, resetAt: 2501 }],
    { status: 429, headers: { "Retry-After": "2" } },
  ),
  task(
    "error-envelope",
    "API",
    "Keep errors machine-readable",
    "Provide a stable error code and matching field details.",
    String.raw`const fields = input.fields || {};
const error = {code:input.code,message:input.message,fields};
return {ok:false,error};`,
    [
      {
        code: "INVALID",
        message: "Check fields",
        fields: { title: "Required" },
      },
    ],
    {
      ok: false,
      error: {
        code: "INVALID",
        message: "Check fields",
        fields: { title: "Required" },
      },
    },
  ),
  task(
    "owner-filter",
    "DATABASE",
    "Scope reads to their owner",
    "Exclude foreign records without mutating stored rows.",
    String.raw`const owned = input.rows.filter(row => row.ownerId === input.ownerId);
const copies = owned.map(row => ({...row}));
return copies;`,
    [
      {
        ownerId: "a",
        rows: [
          { id: 1, ownerId: "a" },
          { id: 2, ownerId: "b" },
        ],
      },
    ],
    [{ id: 1, ownerId: "a" }],
  ),
  task(
    "insert-snapshot",
    "DATABASE",
    "Store an independent snapshot",
    "Prevent later form edits from changing the stored object.",
    String.raw`const copy = structuredClone(input.record);
const rows = [...input.rows,copy];
return rows;`,
    [{ rows: [], record: { id: "x", tags: ["camp"] } }],
    [{ id: "x", tags: ["camp"] }],
  ),
  task(
    "schema-defaults",
    "DATABASE",
    "Apply schema defaults",
    "Fill absent fields while preserving an explicit false value.",
    String.raw`const archived = input.archived ?? false;
const status = input.status ?? 'open';
return {...input,archived,status};`,
    [{ archived: false }],
    { archived: false, status: "open" },
  ),
  task(
    "compound-unique",
    "DATABASE",
    "Design owner-scoped uniqueness",
    "Use both owner and normalized label in a uniqueness key.",
    String.raw`const owner = String(input.ownerId);
const title = input.title.trim().toLowerCase();
return JSON.stringify([owner,title]);`,
    [{ ownerId: "a", title: " Tent " }],
    '["a","tent"]',
  ),
  task(
    "storage-update",
    "DATABASE",
    "Update only the matching row",
    "Change a record without replacing unrelated stored rows.",
    String.raw`const index = input.rows.findIndex(row => row.id === input.id && row.ownerId === input.ownerId);
const rows = input.rows.map((row,i) => i === index ? {...row,...input.patch} : {...row});
return {found:index !== -1,rows};`,
    [
      {
        id: 1,
        ownerId: "a",
        patch: { title: "New" },
        rows: [
          { id: 1, ownerId: "a", title: "Old" },
          { id: 2, ownerId: "b" },
        ],
      },
    ],
    {
      found: true,
      rows: [
        { id: 1, ownerId: "a", title: "New" },
        { id: 2, ownerId: "b" },
      ],
    },
  ),
  task(
    "timestamp-history",
    "DATABASE",
    "Keep the original creation time",
    "Refresh update time without rewriting creation history.",
    String.raw`const createdAt = input.record.createdAt ?? input.now;
const updatedAt = input.now;
return {...input.record,createdAt,updatedAt};`,
    [{ record: { createdAt: 100 }, now: 200 }],
    { createdAt: 100, updatedAt: 200 },
  ),
  task(
    "soft-delete",
    "DATABASE",
    "Exclude discontinued records",
    "Filter soft-deleted records without removing their history.",
    String.raw`const active = input.filter(row => row.deletedAt == null);
const copies = active.map(row => ({...row}));
return copies;`,
    [
      [
        { id: 1, deletedAt: null },
        { id: 2, deletedAt: 123 },
      ],
    ],
    [{ id: 1, deletedAt: null }],
  ),
  task(
    "connection-uri",
    "DATABASE",
    "Validate disposable connections",
    "Accept only explicit MongoDB URIs for a practice database.",
    String.raw`const value = String(input || '');
const ok = /^mongodb(?:\+srv)?:\/\//.test(value) && /\/vow_practice_[a-z0-9_-]+(?:\?|$)/i.test(value);
return {ok,mode:ok ? 'mongo' : 'memory'};`,
    ["mongodb://localhost:27017/vow_practice_camp"],
    { ok: true, mode: "mongo" },
  ),
  task(
    "projection",
    "DATABASE",
    "Project public fields",
    "Leave private storage metadata out of returned records.",
    String.raw`const {id,title,status} = input;
const output = {id,title,status};
return output;`,
    [{ id: "x", title: "Tent", status: "open", secret: "hidden" }],
    { id: "x", title: "Tent", status: "open" },
  ),
  task(
    "aggregate-stock",
    "DATABASE",
    "Aggregate owned quantities",
    "Sum only active records belonging to the requesting owner.",
    String.raw`const rows = input.rows.filter(row => row.ownerId === input.ownerId && !row.archived);
const total = rows.reduce((sum,row) => sum + row.quantity,0);
return {count:rows.length,total};`,
    [
      {
        ownerId: "a",
        rows: [
          { ownerId: "a", quantity: 2 },
          { ownerId: "b", quantity: 8 },
          { ownerId: "a", quantity: 3, archived: true },
        ],
      },
    ],
    { count: 1, total: 2 },
  ),
  task(
    "request-encoding",
    "INTEGRATION",
    "Connect the form to JSON",
    "Encode the browser value with the API's numeric type.",
    String.raw`const quantity = Number(input.quantity);
const body = JSON.stringify({title:input.title,quantity});
return {headers:{'Content-Type':'application/json'},body};`,
    [{ title: "Tent", quantity: "2" }],
    {
      headers: { "Content-Type": "application/json" },
      body: '{"title":"Tent","quantity":2}',
    },
  ),
  task(
    "response-contract",
    "INTEGRATION",
    "Verify response shape",
    "Reject a successful HTTP response with the wrong payload shape.",
    String.raw`const valid = input.ok && Array.isArray(input.body?.records);
const records = valid ? input.body.records : [];
return {ok:Boolean(valid),records};`,
    [{ ok: true, body: { items: [] } }],
    { ok: false, records: [] },
  ),
  task(
    "retry-policy",
    "INTEGRATION",
    "Retry only safe reads",
    "Avoid duplicating writes when a network response is uncertain.",
    String.raw`const safe = input.method === 'GET';
const temporary = input.status === 429 || input.status >= 500;
return safe && temporary && input.attempt < 2;`,
    [{ method: "POST", status: 503, attempt: 0 }],
    false,
  ),
  task(
    "search-order",
    "INTEGRATION",
    "Ignore stale search responses",
    "Keep the most recent search result when responses arrive out of order.",
    String.raw`const current = input.responseId === input.latestId;
const rows = current ? input.incoming : input.existing;
return {applied:current,rows};`,
    [{ responseId: 1, latestId: 2, incoming: ["old"], existing: ["new"] }],
    { applied: false, rows: ["new"] },
  ),
  task(
    "owner-propagation",
    "INTEGRATION",
    "Carry identity across requests",
    "Attach the current owner without mutating shared headers.",
    String.raw`const headers = {...input.headers};
headers['x-owner-id'] = input.ownerId;
return headers;`,
    [{ headers: { Accept: "application/json" }, ownerId: "crew-a" }],
    { Accept: "application/json", "x-owner-id": "crew-a" },
  ),
  task(
    "edit-hydration",
    "INTEGRATION",
    "Hydrate an edit form",
    "Convert stored values to editable strings without losing zero.",
    String.raw`const title = String(input.title ?? '');
const quantity = input.quantity == null ? '' : String(input.quantity);
return {title,quantity};`,
    [{ title: "Tent", quantity: 0 }],
    { title: "Tent", quantity: "0" },
  ),
  task(
    "environment-port",
    "INTEGRATION",
    "Read startup configuration",
    "Reject malformed ports and use a predictable default.",
    String.raw`const value = Number(input || 3000);
const valid = Number.isInteger(value) && value >= 1024 && value <= 65535;
return valid ? value : 3000;`,
    ["99999"],
    3000,
  ),
  task(
    "shutdown-order",
    "INTEGRATION",
    "Release resources in order",
    "Stop incoming requests before closing storage.",
    String.raw`const steps = ['stop-http'];
if(input.connected) steps.push('close-database');
return [...steps,'exit'];`,
    [{ connected: true }],
    ["stop-http", "close-database", "exit"],
  ),
  task(
    "fixture-isolation",
    "INTEGRATION",
    "Keep test fixtures immutable",
    "Create independent records for each test run.",
    String.raw`const records = structuredClone(input);
const first = records[0];
return {records,first};`,
    [[{ id: "a", tags: ["camp"] }]],
    {
      records: [{ id: "a", tags: ["camp"] }],
      first: { id: "a", tags: ["camp"] },
    },
  ),
  task(
    "error-recovery",
    "INTEGRATION",
    "Recover the screen after failure",
    "Release the busy state while retaining the player's input.",
    String.raw`const values = {...input.values};
const error = String(input.error || 'Request failed');
return {busy:false,values,error};`,
    [{ values: { title: "Tent" }, error: "Offline" }],
    { busy: false, values: { title: "Tent" }, error: "Offline" },
  ),
];
