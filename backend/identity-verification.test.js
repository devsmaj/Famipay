const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");
const { createApp } = require("./platform/app");

test("identity verification copy is translated in all supported locales", () => {
  const locales = ["en", "fr-TD", "ar-TD"].map(locale =>
    JSON.parse(fs.readFileSync(path.join(__dirname, `../assets/locales/${locale}.json`), "utf8")),
  );
  const keys = [
    "heading",
    "national_id",
    "passport",
    "consent",
    "face_prompt",
    "blink_prompt",
    "left_prompt",
    "right_prompt",
    "submit",
    "review_queue",
  ];
  for (const locale of locales) {
    for (const key of keys)
      assert.equal(typeof locale.identity_verification[key], "string", `Missing translation: ${key}`);
  }
  for (const key of keys)
    assert.notEqual(locales[1].identity_verification[key], locales[0].identity_verification[key]);
  for (const key of keys)
    assert.notEqual(locales[2].identity_verification[key], locales[0].identity_verification[key]);
});

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/202611290001_identity_verification.sql"),
  "utf8",
);
const correctionsMigration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261208150000_famipay_kyc_corrections.sql"),
  "utf8",
);
const manualApprovalMigration = fs.readFileSync(path.join(__dirname, "../supabase/migrations/202612110001_manual_kyc_approval.sql"), "utf8");
const unblockManualApprovalMigration = fs.readFileSync(path.join(__dirname, "../supabase/migrations/202612110002_unblock_manual_kyc_approval.sql"), "utf8");
const cleanupMigration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261208170000_famipay_kyc_review_rpc_cleanup.sql"),
  "utf8",
);
const ownerId = "11111111-1111-4111-8111-111111111111";
const reviewerId = "22222222-2222-4222-8222-222222222222";
const verificationId = "33333333-3333-4333-8333-333333333333";

async function database() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema storage;
    grant usage on schema auth, storage, public to authenticated, service_role;
    create table auth.users (id uuid primary key);
    create table public.profiles (id uuid primary key, role text not null, active boolean not null);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select nullif(current_setting('request.jwt.claim.role', true), '')
    $$;
    create table storage.buckets (
      id text primary key, name text not null, public boolean not null,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(), bucket_id text not null,
      name text not null, owner_id text, metadata jsonb not null default '{}'
    );
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to authenticated, service_role;
    grant select on storage.buckets to authenticated, service_role;
  `);
  await db.exec(migration);
  await db.exec(correctionsMigration);
  await db.exec(cleanupMigration);
  await db.exec(manualApprovalMigration);
  await db.exec(unblockManualApprovalMigration);
  await db.query("insert into auth.users(id) values ($1), ($2)", [ownerId, reviewerId]);
  await db.query(
    "insert into public.profiles(id, role, active) values ($1, 'customer', true), ($2, 'admin', true)",
    [ownerId, reviewerId],
  );
  return db;
}

async function setIdentity(db, id, role = "authenticated") {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.query("select set_config('request.jwt.claim.role', $1, false)", [role]);
}

test("identity migration gates document, liveness and face-match approval", async () => {
  const db = await database();
  try {
    await setIdentity(db, ownerId);
    const created = await db.query(
      "select public.identity_create_draft('td_national_id') as value",
    );
    assert.equal(created.rows[0].value.status, "draft");
    const id = created.rows[0].value.id;
    const paths = [
      `${ownerId}/${id}/front.jpg`,
      `${ownerId}/${id}/back.jpg`,
      `${ownerId}/${id}/face.jpg`,
      `${ownerId}/${id}/blink.jpg`,
      `${ownerId}/${id}/turn-left.jpg`,
      `${ownerId}/${id}/turn-right.jpg`,
    ];
    await db.exec("set role authenticated");
    await setIdentity(db, ownerId);
    await db.query(
      "insert into storage.objects(bucket_id, name, owner_id) values ('famipay-identity-documents', $1, $2)",
      [paths[0], ownerId],
    );
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id, name, owner_id) values ('famipay-identity-documents', $1, $2)",
        [`${ownerId}/${id}/unexpected.jpg`, ownerId],
      ),
    );
    await db.exec("reset role");
    await db.query(
      "insert into storage.objects(bucket_id, name, owner_id) select 'famipay-identity-documents', unnest($1::text[]), $2",
      [paths.slice(1), ownerId],
    );
    await db.query(
      `select public.identity_submit($1, 'td_national_id', '1234', $2, $3, $4::text[])`,
      [id, paths[0], paths[1], paths.slice(2)],
    );
    await assert.rejects(
      db.query("select public.identity_create_draft('td_passport')"),
      /already awaiting review/,
    );

    await setIdentity(db, reviewerId);
    await db.exec("set role authenticated");
    const privateRows = await db.query(
      "select count(*)::int as count from storage.objects where bucket_id = 'famipay-identity-documents'",
    );
    assert.equal(privateRows.rows[0].count, 0, "another account cannot read private document objects");
    await db.exec("reset role");
    await db.exec("set role service_role");
    await assert.rejects(
      db.query("select public.identity_review($1,$2,'approved',null,'{}',false,false,false,false)", [reviewerId,id]),
      /Automated approval requires successful provider document, liveness and face-match checks/,
    );
    await db.exec("reset role");

    await setIdentity(db, ownerId, "service_role");
    await db.query(
      `select public.identity_record_provider_result($1, 'provider-ref', true, true, true, 0.97)`,
      [id],
    );
    await setIdentity(db, reviewerId);
    await db.exec("set role service_role");
    await db.query("select public.identity_review($1,$2,'approved','Reviewed','{}',false,false,false,false)", [reviewerId,id]);
    await db.exec("reset role");
    const status = await db.query(
      "select status, provider_status, face_match_score from public.identity_verifications where id = $1",
      [id],
    );
    assert.deepEqual(status.rows[0], {
      status: "approved",
      provider_status: "passed",
      face_match_score: "0.9700",
    });
    const profile = await db.query(
      "select identity_verified from public.profiles where id = $1",
      [ownerId],
    );
    assert.equal(profile.rows[0].identity_verified, true);
    await setIdentity(db, ownerId);
    const revised = await db.query("select public.identity_create_draft('td_passport') as value");
    assert.equal(revised.rows[0].value.status, "draft", "an approved customer can create a correction revision");
    assert.notEqual(revised.rows[0].value.id, id, "corrections preserve the previously approved record");
    const unverified = await db.query("select identity_verified from public.profiles where id=$1", [ownerId]);
    assert.equal(unverified.rows[0].identity_verified, false, "editing invalidates the old approval until the new revision is reviewed");
  } finally {
    await db.close();
  }
});

test("identity APIs allow manual review without provider credentials", async () => {
  const calls = [];
  const db = {
    configured: true,
    url: "https://supabase.example",
    authenticate: async token => {
      if (token !== "customer-token") throw Object.assign(new Error("Please sign in."), {status: 401});
      return {id: ownerId, role: "customer"};
    },
    rpc: async (...args) => { calls.push(args); return {id: verificationId}; },
    rows: async () => [],
    call: async () => { throw new Error("Storage must not be accessed."); },
  };
  const server = createApp({env: {}, db}).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const webCors = await fetch(`${base}/health`, {
      headers: {Origin: "https://devsmaj.github.io"},
    });
    assert.equal(webCors.headers.get("access-control-allow-origin"), "https://devsmaj.github.io");
    const androidCors = await fetch(`${base}/health`, {
      headers: {Origin: "https://localhost"},
    });
    assert.equal(androidCors.headers.get("access-control-allow-origin"), "https://localhost");
    const config = await fetch(`${base}/identity-verifications/config`, {
      headers: {Authorization: "Bearer customer-token"},
    });
    assert.equal((await config.json()).providerConfigured, false);
    const draft = await fetch(`${base}/identity-verifications/drafts`, {
      method: "POST",
      headers: {Authorization: "Bearer customer-token", "Content-Type": "application/json"},
      body: JSON.stringify({documentType: "td_national_id"}),
    });
    assert.equal(draft.status, 201);
    assert.deepEqual(calls, [["identity_create_draft", {p_document_type: "td_national_id"}, "customer-token"]]);
    const unauthenticated = await fetch(`${base}/identity-verifications`);
    assert.equal(unauthenticated.status, 401);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("provider results require strict checks and never auto-approve a submission", async () => {
  const calls = [];
  const storageCalls = [];
  const expectedPaths = [
    `${ownerId}/${verificationId}/front.jpg`,
    `${ownerId}/${verificationId}/back.jpg`,
    `${ownerId}/${verificationId}/face.jpg`,
    `${ownerId}/${verificationId}/blink.jpg`,
    `${ownerId}/${verificationId}/turn-left.jpg`,
    `${ownerId}/${verificationId}/turn-right.jpg`,
  ];
  const db = {
    configured: true,
    url: "https://supabase.example",
    authenticate: async token => {
      if (token !== "customer-token") throw Object.assign(new Error("Please sign in."), {status: 401});
      return {id: ownerId, role: "customer"};
    },
    rpc: async (name, body, token, service) => {
      calls.push({name, body, token, service});
      return {provider_status: "passed"};
    },
    rows: async (table, query) => {
      if (table !== "identity_verifications") return [];
      if (query.startsWith("id=eq.")) return [{
        id: verificationId,
        user_id: ownerId,
        document_type: "td_national_id",
        document_last_four: "1234",
        document_front_path: expectedPaths[0],
        document_back_path: expectedPaths[1],
        liveness_paths: expectedPaths.slice(2),
        status: "submitted",
        provider_status: "not_checked",
      }];
      return [];
    },
    call: async (path, options) => {
      storageCalls.push({path, options});
      return {signedURL: "/storage/v1/object/sign/private/temp"};
    },
  };
  const server = createApp({
    env: {
      FAMIPAY_IDENTITY_PROVIDER_URL: "https://provider.example/verify",
      FAMIPAY_IDENTITY_PROVIDER_TOKEN: "server-only-secret",
      SUPABASE_SERVICE_ROLE_KEY: "server-only-database-key",
    },
    db,
    fetch: async (url, options) => {
      assert.equal(String(url), "https://provider.example/verify");
      assert.equal(options.headers.Authorization, "Bearer server-only-secret");
      const request = JSON.parse(options.body);
      assert.deepEqual(request.liveness.challenges, ["blink", "turn_left", "turn_right"]);
      assert.equal(request.documents.front, "https://supabase.example/storage/v1/object/sign/private/temp");
      assert.equal("document_number" in request, false);
      return {
        ok: true,
        json: async () => ({
          reference: "provider-ref",
          document_passed: true,
          liveness_passed: true,
          face_match_passed: true,
          face_match_score: 0.97,
        }),
      };
    },
  }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const response = await fetch(`${base}/identity-verifications/${verificationId}/retry`, {
      method: "POST",
      headers: {Authorization: "Bearer customer-token"},
    });
    assert.equal(response.status, 200);
    assert.equal(storageCalls.length, 6);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].name, "identity_record_provider_result");
    assert.equal(calls[0].service, true);
    const result = await response.json();
    assert.equal(result.status, "submitted");
    assert.equal(result.provider_status, "passed");
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});


test("manual KYC approval records independent evidence without rewriting provider verification", async () => {
  const db = await database();
  try {
    await db.query(
      "insert into public.identity_verifications (id,user_id,document_type,status,provider_status,document_check_passed,liveness_check_passed,face_match_passed,document_front_path,document_back_path,liveness_paths,submitted_at) values ($1,$2,'td_national_id','submitted','unavailable',false,false,false,$3,$4,$5::text[],now())",
      [verificationId,ownerId,ownerId+"/"+verificationId+"/front.jpg",ownerId+"/"+verificationId+"/back.jpg",[ownerId+"/"+verificationId+"/face.jpg",ownerId+"/"+verificationId+"/blink.jpg"]],
    );
    await setIdentity(db, reviewerId);
    await db.exec("set role service_role");
    await db.query(
      "select public.identity_review($1,$2,'approved','Manual review completed','{}',true,true,true,true)",
      [reviewerId,verificationId],
    );
    await db.exec("reset role");
    const result=await db.query("select status,provider_status,manual_review,manual_document_verified,manual_liveness_verified,manual_face_match_verified,manual_reviewed_by,manual_review_note from public.identity_verifications where id=$1",[verificationId]);
    assert.equal(result.rows[0].status,"approved");
    assert.equal(result.rows[0].provider_status,"unavailable");
    assert.equal(result.rows[0].manual_review,true);
    assert.equal(result.rows[0].manual_document_verified,true);
    assert.equal(result.rows[0].manual_liveness_verified,true);
    assert.equal(result.rows[0].manual_face_match_verified,true);
    assert.equal(result.rows[0].manual_reviewed_by,reviewerId);
    assert.equal(result.rows[0].manual_review_note,'Manual review completed');
    const profile=await db.query("select identity_verified from public.profiles where id=$1",[ownerId]);
    assert.equal(profile.rows[0].identity_verified,true);
    const audit=await db.query("select detail->>'review_method' as method,detail->'manual_evidence' as evidence from public.identity_verification_audit where verification_id=$1 and event='approved'",[verificationId]);
    assert.equal(audit.rows[0].method,"manual");
    assert.equal(audit.rows[0].evidence.document_verified,true);
  } finally { await db.close(); }
});

test("review APIs require an administrator and return only short-lived signed documents", async () => {
  const calls = [];
  const verification = {
    id: verificationId,
    user_id: ownerId,
    status: "submitted",
    document_type: "td_national_id",
    provider_status: "unavailable",
    document_check_passed: false,
    liveness_check_passed: false,
    face_match_passed: false,
    face_match_score: null,
    document_front_path: `${ownerId}/${verificationId}/front.jpg`,
    document_back_path: `${ownerId}/${verificationId}/back.jpg`,
    liveness_paths: [
      `${ownerId}/${verificationId}/face.jpg`,
      `${ownerId}/${verificationId}/blink.jpg`,
      `${ownerId}/${verificationId}/turn-left.jpg`,
      `${ownerId}/${verificationId}/turn-right.jpg`,
    ],
  };
  const db = {
    configured: true,
    url: "https://supabase.example",
    authenticate: async token => {
      if (token === "admin-token") return {id: reviewerId, role: "admin"};
      if (token === "customer-token") return {id: ownerId, role: "customer"};
      throw Object.assign(new Error("Please sign in."), {status: 401});
    },
    rows: async (_table, query) => query.startsWith("id=eq.")
      ? [{...verification}]
      : [{...verification, document_front_path: undefined, document_back_path: undefined, liveness_paths: undefined}],
    rpc: async (name, body, token, service) => {
      calls.push({name, body, token, service});
      return {id: verificationId, status: body.p_decision};
    },
    call: async (path, options) => {
      calls.push({path, options});
      return {signedURL: "/storage/v1/object/sign/private/reviewer-link"};
    },
  };
  const server = createApp({env: {}, db}).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const forbidden = await fetch(`${base}/admin/identity-verifications/${verificationId}/review`, {
      method: "POST",
      headers: {Authorization: "Bearer customer-token", "Content-Type": "application/json"},
      body: JSON.stringify({decision: "approved"}),
    });
    assert.equal(forbidden.status, 403);
    assert.equal(calls.length, 0);

    const queue = await fetch(`${base}/admin/identity-verifications`, {
      headers: {Authorization: "Bearer admin-token"},
    });
    assert.equal(queue.status, 200);
    assert.equal((await queue.json()).length, 1);
    const documents = await fetch(`${base}/admin/identity-verifications/${verificationId}/documents`, {
      headers: {Authorization: "Bearer admin-token"},
    });
    assert.equal(documents.status, 200);
    const signed = await documents.json();
    assert.match(signed.front, /reviewer-link/);
    assert.equal(calls.filter(call => call.options?.service).length, 6);

    const rejected = await fetch(`${base}/admin/identity-verifications/${verificationId}/review`, {
      method: "POST",
      headers: {Authorization: "Bearer admin-token", "Content-Type": "application/json"},
      body: JSON.stringify({decision: "rejected", note: "Document image is unreadable."}),
    });
    assert.equal(rejected.status, 200);
    assert.equal(calls.at(-1).name, "identity_review");
    const rpcCallsBeforeIncompleteApproval = calls.length;
    const missingManualEvidence = await fetch(`${base}/admin/identity-verifications/${verificationId}/review`, {
      method: "POST",
      headers: {Authorization: "Bearer admin-token", "Content-Type": "application/json"},
      body: JSON.stringify({decision: "approved"}),
    });
    assert.equal(missingManualEvidence.status, 400);
    assert.equal(calls.length, rpcCallsBeforeIncompleteApproval, "incomplete manual approval must not reach the database");

    const manualApproval = await fetch(`${base}/admin/identity-verifications/${verificationId}/review`, {
      method: "POST",
      headers: {Authorization: "Bearer admin-token", "Content-Type": "application/json"},
      body: JSON.stringify({decision: "approved", note: "Reviewed the identity document and liveness evidence.", manual_evidence: {document_verified:true,liveness_verified:true,face_match_verified:true}}),
    });
    assert.equal(manualApproval.status, 200);
    assert.equal(calls.at(-1).body.p_manual_review, true);
    assert.equal(calls.at(-1).body.p_reviewer_id, reviewerId);
    assert.equal(calls.at(-1).body.p_manual_document_verified, true);
    assert.equal(calls.at(-1).body.p_manual_liveness_verified, true);
    assert.equal(calls.at(-1).body.p_manual_face_match_verified, true);
    assert.equal(calls.at(-1).service, true);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
