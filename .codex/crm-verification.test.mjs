import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { mock, test } from "node:test";
import React, { act } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import renderer from "react-test-renderer";
import ts from "typescript";

const cloudUrl = "https://synthetic-cloud.example.invalid";
const migration = process.env.CRM_NOTE_MIGRATION;
let database;
if (migration) {
  const { PGlite } = await import("@electric-sql/pglite");
  database = new PGlite();
  await database.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  await database.exec(readFileSync(migration, "utf8"));
  process.env.SUPABASE_URL = cloudUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_synthetic_only";
  test.after(() => database.close());
}

const typescriptImports = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`./${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code === "ERR_MODULE_NOT_FOUND" && specifier.startsWith("./") && !specifier.endsWith(".ts")) {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw error;
    }
  },
});
const { QuoteSubmissionInput, submitQuoteToCrmServer } = await import("./pool-crm.server.ts");
const tracking = await import("./pool-tracking.ts");
const pool = await import("./pool.ts");
const catalog = await import("./pool-catalog.ts");
const addons = await import("./pool-addons.ts");
const noteWorkers = migration ? await Promise.all([
  import("./pool-crm-notes.server.ts?worker=one"),
  import("./pool-crm-notes.server.ts?worker=two"),
]) : [];
test.after(() => typescriptImports.deregister());

Object.assign(process.env, {
  GHL_API_TOKEN: "synthetic-test-token",
  GHL_VISUALIZER_PIPELINE_ID: "synthetic-pipeline",
  GHL_VISUALIZER_NEW_REQUEST_STAGE_ID: "synthetic-stage",
  GHL_VISUALIZER_LOCATION_ID: "synthetic-location",
});

const fixture = (name) => QuoteSubmissionInput.parse({
  firstName: "Synthetic",
  lastName: "CRM Test",
  email: "crm-test@example.invalid",
  consent: true,
  designSummary: "Generic rectangle pool, size 25%",
  selectedModel: "Rectangle",
  idempotencyKey: `synthetic-${name}`,
});

const duplicateOpportunity = () => Response.json({
  code: "OPPORTUNITY_NO_DUPLICATE",
  meta: { existingId: "opportunity-1" },
}, { status: 400 });
const noteSearch = (notes) => Response.json({ notes, total: notes.length, count: notes.length });
const notePath = "/opportunities/opportunity-1/notes/";

// Keep all HTTP offline. Route the small subset of PostgREST used by the
// claims adapter to real Postgres statements in the temporary database.
async function simulateCloud(url, request) {
  assert.equal(url.pathname, "/rest/v1/crm_note_claims");
  assert.equal(new Headers(request.headers).get("apikey"), "sb_secret_synthetic_only");
  const columns = new Set(["claim_key", "owner_id", "claim_token", "state", "created_at"]);
  const column = (name) => {
    assert.ok(columns.has(name), `Unexpected claim column: ${name}`);
    return name;
  };
  const filters = [...url.searchParams].filter(([key]) => columns.has(key));
  const values = [];
  const bind = (value) => { values.push(value); return `$${values.length}`; };
  const conditions = () => {
    assert.ok(filters.length > 0);
    return filters.map(([key, filter]) => {
      assert.ok(filter.startsWith("eq."));
      return `${column(key)} = ${bind(filter.slice(3))}`;
    }).join(" and ");
  };
  const table = "public.crm_note_claims";
  const prefer = new Headers(request.headers).get("Prefer") ?? "";
  let statement;
  switch (request.method) {
    case "POST": {
      const body = JSON.parse(request.body);
      const row = Array.isArray(body) ? body[0] : body;
      const keys = Object.keys(row).map(column);
      const onConflict = prefer.includes("resolution=ignore-duplicates") ? " on conflict (claim_key) do nothing" : "";
      statement = `insert into ${table} (${keys.join(",")}) values (${keys.map((key) => bind(row[key])).join(",")})${onConflict} returning *`;
      break;
    }
    case "GET":
      statement = `select * from ${table} where ${conditions()}`;
      break;
    case "PATCH": {
      const row = JSON.parse(request.body);
      const sets = Object.entries(row).map(([key, value]) => `${column(key)} = ${bind(value)}`);
      statement = `update ${table} set ${sets.join(",")} where ${conditions()} returning *`;
      break;
    }
    case "DELETE":
      statement = `delete from ${table} where ${conditions()} returning *`;
      break;
    default:
      throw new Error(`Unexpected method: ${request.method}`);
  }
  try {
    const { rows } = await database.query(statement, values);
    const status = request.method === "POST" ? 201 : 200;
    if (request.method !== "GET" && !prefer.includes("return=representation")) {
      return new Response(null, { status });
    }
    const accept = new Headers(request.headers).get("Accept") ?? "";
    return Response.json(accept.includes("vnd.pgrst.object") ? rows[0] ?? null : rows, { status });
  } catch (error) {
    return Response.json({ code: error.code, message: error.message }, { status: error.code === "23505" ? 409 : 400 });
  }
}

function simulateCrm(onCreate = () => undefined, { onSearch, onNote, cloudDown = false } = {}) {
  const calls = [];
  const stub = mock.method(globalThis, "fetch", async (url, request) => {
    const target = new URL(url);
    if (target.origin === cloudUrl && database) {
      return cloudDown ? Response.json({ code: "unavailable" }, { status: 503 }) : simulateCloud(target, request);
    }
    assert.equal(target.origin, "https://services.leadconnectorhq.com");
    const path = target.pathname;
    const body = JSON.parse(request.body);
    calls.push({ path, body });
    switch (path) {
      case "/contacts/upsert":
        return Response.json({ contact: { id: "contact-1" } });
      case "/opportunities/":
        return onCreate() ?? Response.json({ id: "opportunity-1" });
      case "/notes/search":
      case "/notes/search/":
        assert.deepEqual(body.relations, ["opportunity-1"]);
        assert.equal(new Headers(request.headers).get("Version"), "v3");
        return onSearch?.(body) ?? noteSearch([]);
      case notePath:
        return onNote?.(body) ?? Response.json({});
      default:
        throw new Error(`Unexpected request: ${path}`);
    }
  });
  return { calls, restore: () => stub.mock.restore() };
}

test("first delivery and immediate same-key replay send one opportunity and text-only notes", async (t) => {
  const crm = simulateCrm();
  t.after(crm.restore);
  const input = fixture("replay");
  const first = await submitQuoteToCrmServer(input);
  const second = await submitQuoteToCrmServer(input);
  assert.deepEqual(first, { sent: true, leadId: "opportunity-1", idempotencyKey: input.idempotencyKey });
  assert.deepEqual(second, first);
  assert.deepEqual(crm.calls.map(({ path }) => path), [
    "/contacts/upsert", "/opportunities/", "/notes/search", notePath,
  ]);
  assert.deepEqual(Object.keys(crm.calls[0].body).sort(), ["email", "firstName", "lastName", "locationId"]);
  assert.deepEqual(Object.keys(crm.calls[1].body).sort(), [
    "contactId", "locationId", "name", "pipelineId", "pipelineStageId", "status",
  ]);
  assert.deepEqual(Object.keys(crm.calls[3].body), ["body"]);
  assert.match(crm.calls[3].body.body, /Design summary: Generic rectangle pool/);
  assert.doesNotMatch(JSON.stringify(crm.calls), /https?:|data:image|blob:/i);
});

test("same key after five minutes reaches opportunity creation again", async (t) => {
  const crm = simulateCrm();
  t.after(crm.restore);
  const now = Date.now();
  const clock = mock.method(Date, "now", () => now);
  t.after(() => clock.mock.restore());
  const input = fixture("expiry");
  assert.equal((await submitQuoteToCrmServer(input)).sent, true);
  clock.mock.mockImplementation(() => now + 300_001);
  assert.equal((await submitQuoteToCrmServer(input)).sent, true);
  assert.equal(crm.calls.filter(({ path }) => path === "/opportunities/").length, 2);
});

test("concurrent same-key calls should send at most one opportunity create request", async (t) => {
  const crm = simulateCrm();
  t.after(crm.restore);
  const input = fixture("concurrent");
  const [first, second] = await Promise.all([
    submitQuoteToCrmServer(input),
    submitQuoteToCrmServer(input),
  ]);
  assert.equal(first.sent, true);
  assert.deepEqual(second, first);
  assert.equal(crm.calls.filter(({ path }) => path === "/opportunities/").length, 1);
});

for (const [name, fail] of [
  ["http-503", () => Response.json({}, { status: 503 })],
  ["timeout", () => { throw new Error("Simulated timeout"); }],
]) {
  test(`same-key retry recovers after ${name}`, async (t) => {
    let attempts = 0;
    const crm = simulateCrm(() => ++attempts === 1 ? fail() : undefined);
    t.after(crm.restore);
    const input = fixture(name);
    const first = await submitQuoteToCrmServer(input);
    assert.equal(first.sent, false);
    assert.equal(first.retryable, true);
    const retry = await submitQuoteToCrmServer(input);
    assert.deepEqual({ attempts, sent: retry.sent }, { attempts: 2, sent: true });
  });
}

test("ordinary opportunity validation error is non-retryable", async (t) => {
  const crm = simulateCrm(() => Response.json({}, { status: 400 }));
  t.after(crm.restore);
  const result = await submitQuoteToCrmServer(fixture("validation"));
  assert.equal(result.sent, false);
  assert.equal(result.status, 400);
  assert.equal(result.retryable, false);
  assert.equal(crm.calls.length, 2);
});

test("retry after a committed timeout returns the existing opportunity when HighLevel rejects duplicates", async (t) => {
  const opportunities = new Set();
  const crm = simulateCrm(() => {
    if (opportunities.has("opportunity-1")) {
      return duplicateOpportunity();
    }
    opportunities.add("opportunity-1");
    throw new Error("Simulated timeout after creation");
  });
  t.after(crm.restore);
  const input = fixture("committed-timeout");
  assert.equal((await submitQuoteToCrmServer(input)).retryable, true);
  const result = await submitQuoteToCrmServer(input);
  assert.deepEqual(result, { sent: true, leadId: "opportunity-1", idempotencyKey: input.idempotencyKey });
  assert.equal(opportunities.size, 1);
  assert.equal(crm.calls.filter(({ path }) => path === "/opportunities/").length, 2);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("a saved note with the exact marker is reused on opportunity recovery", async (t) => {
  const input = fixture("existing-note");
  const crm = simulateCrm(duplicateOpportunity, {
    onSearch: () => noteSearch([{
      id: "note-1",
      body: `Selected model: Rectangle\nDesign summary: Generic rectangle pool, size 25%\nConsent acknowledged: yes\nSource: Backyard Pool Visualizer (private prototype)\nIdempotency key: ${input.idempotencyKey}`,
    }]),
  });
  t.after(crm.restore);
  assert.equal((await submitQuoteToCrmServer(input)).sent, true);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 0);
});

test("a note lookup failure never triggers a blind write", async (t) => {
  const crm = simulateCrm(duplicateOpportunity, {
    onSearch: () => Response.json({}, { status: 403 }),
  });
  t.after(crm.restore);
  assert.equal((await submitQuoteToCrmServer(fixture("lookup-forbidden"))).sent, false);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 0);
});

test("a malformed note lookup cannot be treated as an empty result", async (t) => {
  const crm = simulateCrm(duplicateOpportunity, { onSearch: () => Response.json({}) });
  t.after(crm.restore);
  assert.equal((await submitQuoteToCrmServer(fixture("bad-lookup"))).sent, false);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 0);
});

test("a different submission key with the same prefix does not suppress the note", async (t) => {
  const input = fixture("note-prefix");
  const crm = simulateCrm(duplicateOpportunity, {
    onSearch: () => noteSearch([{
      id: "note-other",
      bodyText: `Selected model: Rectangle\nDesign summary: Generic rectangle pool, size 25%\nConsent acknowledged: yes\nSource: Backyard Pool Visualizer (private prototype)\nIdempotency key: ${input.idempotencyKey}-other`,
    }]),
  });
  t.after(crm.restore);
  assert.equal((await submitQuoteToCrmServer(input)).sent, true);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("retry reconciles an ambiguous note write without posting it twice", async (t) => {
  let creates = 0;
  const notes = [];
  const crm = simulateCrm(() => ++creates === 1
    ? Response.json({ opportunity: { id: "opportunity-1" } })
    : duplicateOpportunity(), {
    onSearch: () => noteSearch(notes),
    onNote: ({ body }) => {
      notes.push({ id: "note-1", body });
      throw new Error("Simulated timeout after note commit");
    },
  });
  t.after(crm.restore);
  const input = fixture("note-committed-timeout");
  const first = await submitQuoteToCrmServer(input);
  if (!first.sent) {
    assert.equal(first.retryable, true);
    assert.equal((await submitQuoteToCrmServer(input)).sent, true);
  }
  assert.equal(notes.length, 1);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("an ambiguous note write with no visible note is never immediately replayed", async (t) => {
  let creates = 0;
  const crm = simulateCrm(() => ++creates === 1 ? undefined : duplicateOpportunity(), {
    onNote: () => { throw new Error("Simulated note timeout"); },
  });
  t.after(crm.restore);
  const input = fixture("note-unknown");
  assert.equal((await submitQuoteToCrmServer(input)).sent, false);
  assert.equal((await submitQuoteToCrmServer(input)).sent, false);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("a rate-limited note write can retry after a successful lookup", async (t) => {
  let creates = 0;
  let writes = 0;
  const crm = simulateCrm(() => ++creates === 1 ? undefined : duplicateOpportunity(), {
    onNote: () => ++writes === 1 ? Response.json({}, { status: 429 }) : undefined,
  });
  t.after(crm.restore);
  const input = fixture("note-rate-limit");
  const first = await submitQuoteToCrmServer(input);
  assert.equal(first.sent, false);
  assert.equal(first.retryable, true);
  assert.equal((await submitQuoteToCrmServer(input)).sent, true);
  assert.equal(writes, 2);
  assert.ok(crm.calls.some(({ path }) => path.startsWith("/notes/search")));
});

test("unconfirmed opportunity ID does not target the contact with a note write", async (t) => {
  const crm = simulateCrm(() => Response.json({}));
  t.after(crm.restore);
  assert.equal((await submitQuoteToCrmServer(fixture("missing-opportunity-id"))).sent, false);
  assert.deepEqual(crm.calls.map(({ path }) => path), ["/contacts/upsert", "/opportunities/"]);
});

test("claim table exposes only the required service role operations", { skip: !migration }, async () => {
  const { rows: [row] } = await database.query(`
    select relrowsecurity as rls,
      has_table_privilege('anon', oid, 'select, insert, update, delete') as anon_access,
      has_table_privilege('authenticated', oid, 'select, insert, update, delete') as authenticated_access,
      has_table_privilege('service_role', oid, 'select') as service_read,
      has_table_privilege('service_role', oid, 'insert') as service_insert,
      has_table_privilege('service_role', oid, 'update') as service_update,
      has_table_privilege('service_role', oid, 'delete') as service_delete
    from pg_class where oid = 'public.crm_note_claims'::regclass
  `);
  assert.deepEqual(row, {
    rls: true, anon_access: false, authenticated_access: false,
    service_read: true, service_insert: true, service_update: true, service_delete: true,
  });
});

test("independent server modules racing on the same Postgres claim issue one note POST", { skip: !migration, timeout: 5000 }, async (t) => {
  let release;
  let entered;
  const holdWrite = new Promise((resolve) => { release = resolve; });
  const noteEntered = new Promise((resolve) => { entered = resolve; });
  const crm = simulateCrm(undefined, {
    onNote: async () => {
      entered();
      await holdWrite;
      return Response.json({});
    },
  });
  t.after(crm.restore);
  const input = fixture("shared-lock");
  const attach = (worker) => worker.attachDesignNote(
    "synthetic-test-token", "synthetic-location", "opportunity-1", input,
  );
  const winner = attach(noteWorkers[0]);
  try {
    await Promise.race([
      noteEntered,
      winner.then((result) => assert.fail(`First attempt finished before note POST: ${JSON.stringify(result)}`)),
    ]);
    const loser = await attach(noteWorkers[1]);
    assert.equal(loser.ok, false);
    assert.equal(loser.retryable, true);
    assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
  } finally {
    release();
  }
  assert.equal((await winner).ok, true);
  assert.equal((await attach(noteWorkers[1])).ok, true);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("a different server module cannot replay an unconfirmed note write", { skip: !migration }, async (t) => {
  const notes = [];
  const crm = simulateCrm(undefined, {
    onSearch: () => noteSearch(notes),
    onNote: ({ body }) => {
      notes.push({ id: "note-1", body });
      throw new Error("Simulated timeout after commit");
    },
  });
  t.after(crm.restore);
  const input = fixture("shared-uncertain");
  const attach = (worker) => worker.attachDesignNote(
    "synthetic-test-token", "synthetic-location", "opportunity-1", input,
  );
  const first = await attach(noteWorkers[0]);
  assert.equal(first.ok, false);
  const note = notes.pop();
  assert.ok(note);
  const beforeIndexing = await attach(noteWorkers[1]);
  assert.equal(beforeIndexing.ok, false);
  assert.equal(beforeIndexing.retryable, true);
  notes.push(note);
  assert.equal((await attach(noteWorkers[1])).ok, true);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("no server can write a note when the shared claim store is unavailable", { skip: !migration }, async (t) => {
  const crm = simulateCrm(undefined, { cloudDown: true });
  t.after(crm.restore);
  const result = await submitQuoteToCrmServer(fixture("cloud-offline"));
  assert.equal(result.sent, false);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 0);
});

test("a failed lookup releases only the claim that had no note write", { skip: !migration }, async (t) => {
  let lookups = 0;
  const crm = simulateCrm(duplicateOpportunity, {
    onSearch: () => ++lookups === 1 ? Response.json({}, { status: 503 }) : noteSearch([]),
  });
  t.after(crm.restore);
  const input = fixture("shared-lookup-retry");
  const attach = (worker) => worker.attachDesignNote(
    "synthetic-test-token", "synthetic-location", "opportunity-1", input,
  );
  assert.equal((await attach(noteWorkers[0])).ok, false);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 0);
  assert.equal((await attach(noteWorkers[1])).ok, true);
  assert.equal(crm.calls.filter(({ path }) => path === notePath).length, 1);
});

test("QuoteCard rapid submit and retry clicks preserve the first payload even after the design changes", async (t) => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let tree;
  t.after(async () => {
    try {
      if (tree) await act(async () => tree.unmount());
    } finally {
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    }
  });
  const attempts = [];
  const submitQuote = async ({ data }) => {
    attempts.push(structuredClone(data));
    return attempts.length === 1
      ? { sent: false, retryable: true, reason: "network_error" }
      : { sent: true, idempotencyKey: data.idempotencyKey };
  };
  const module = { exports: {} };
  const source = readFileSync(new URL("./QuoteCard.tsx", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const ui = {
    button: { Button: "button" },
    checkbox: { Checkbox: "checkbox" },
    input: { Input: "input" },
    label: { Label: "label" },
    textarea: { Textarea: "textarea" },
  };
  const require = (name) => {
    if (name === "react") return { ...React, default: React };
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name === "@tanstack/react-start") return { useServerFn: (fn) => fn };
    if (name === "lucide-react") return new Proxy({}, { get: () => "icon" });
    if (name === "@/lib/pool") return pool;
    if (name === "@/lib/pool-catalog") return catalog;
    if (name === "@/lib/pool-addons") return addons;
    if (name === "@/lib/pool-tracking") return tracking;
    if (name === "@/lib/pool-crm.functions") return { submitQuote };
    if (name.startsWith("@/components/ui/")) return ui[name.split("/").at(-1)];
    throw new Error(`Unexpected import: ${name}`);
  };
  new Function("require", "module", "exports", outputText)(require, module, module.exports);
  const { QuoteCard } = module.exports;
  const image = { name: "synthetic.png", naturalWidth: 1600, naturalHeight: 1000 };
  const transform = { x: 800, y: 500, width: 400, rotation: 0 };
  const card = (width) => React.createElement(QuoteCard, {
    image, transform: { ...transform, width }, shape: "rectangle",
    entryId: "generic-rectangle",
    appearance: { perspective: 28, shadow: 34, turn: 0, flipped: false },
  });
  await act(async () => { tree = renderer.create(card(400)); });
  await act(async () => {
    tree.root.findByProps({ id: "q-name", autoComplete: "name" }).props.onChange({ target: { value: "Synthetic Tester" } });
    tree.root.findByProps({ id: "q-email", autoComplete: "email" }).props.onChange({ target: { value: "crm-test@example.invalid" } });
    tree.root.findByType("checkbox").props.onCheckedChange(true);
  });
  const submit = tree.root.findByType("form").props.onSubmit;
  await act(async () => {
    const event = { preventDefault() {} };
    await Promise.all([submit(event), submit(event)]);
  });
  assert.equal(attempts.length, 1);
  assert.match(tree.root.findByProps({ role: "status" }).findByType("h3").children.join(" "), /confirm/i);
  await act(async () => tree.update(card(700)));
  const retry = tree.root.findByProps({ role: "status" }).findAllByType("button")[0];
  assert.match(retry.children.join(" "), /Try again/);
  await act(async () => {
    retry.props.onClick();
    retry.props.onClick();
  });
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[1], attempts[0]);
  assert.deepEqual(Object.keys(attempts[1]).sort(), [
    "consent", "designSummary", "email", "firstName", "idempotencyKey",
    "lastName", "notes", "phone", "selectedModel",
  ]);
});
