import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "file::memory:";
process.env.INCISOR_OFFLINE = "true";
const { bootstrapDatabase } = await import("../src/db/seed.js");
const { sqlite } = await import("../src/db/client.js");
const { coralService } = await import("../src/services/coral/CoralService.js");
const { chatNlpService } = await import("../src/services/ai/ChatNlpService.js");
const { nlpEngine } = await import("../src/services/ai/NlpEngine.js");

before(bootstrapDatabase);
after(() => sqlite.close());

test("startup preserves existing data and linked records", async () => {
  await sqlite.execute("update incidents set occurrences = 777 where id='inc_checkout_502'");
  await bootstrapDatabase();
  const data = await coralService.correlateIncident("inc_checkout_502");
  assert.equal(data.incident.occurrences, 777);
  assert.equal(data.alerts.length, 3);
});

test("critical query returns only open incidents through the agent", async () => {
  const result = await chatNlpService.process("Show open critical incidents");
  assert.equal(result.card?.type, "query-result");
  const rows = result.card?.props.rows as Array<{ id: string }>;
  assert.deepEqual(rows.map((row) => row.id).sort(), ["inc_db_cluster", "inc_rate_limiter"]);
});

test("SQL filters decimal risk and elapsed time", async () => {
  for (const [prompt, expected] of [
    ["Show commits with risk score > 0.8", 4],
    ["Show incidents from the past hour", 0],
  ] as const) {
    const query = await nlpEngine.generateSql(prompt, await coralService.schemaForPrompt(prompt));
    assert.equal((await coralService.executeQuery(query)).rows.length, expected);
  }
});

test("RCA avoids invented deployments and discussions", async () => {
  const data = await coralService.correlateIncident("inc_ingest_queue");
  let report = "";
  for await (const chunk of nlpEngine.generateRca(data)) report += chunk;
  assert.match(report, /No deployment is linked/);
  assert.doesNotMatch(report, /roll back|discussion captured|<details>/i);
});

test("agent keeps incident IDs and deduplicates deployments", async () => {
  const rca = await chatNlpService.process("Run RCA for inc_checkout_502");
  assert.equal(rca.card?.props.incidentId, "inc_checkout_502");
  const scan = await chatNlpService.process("Scan for anomalies");
  assert.equal(scan.card?.type, "proactive-revert");
  assert.equal(scan.text.split("9f41c2a").length, 2);
});

test("profile URLs and handles target public repositories, never incidents", async () => {
  for (const prompt of [
    "Give me all repositories from this GitHub profile. https://github.com/harshhhuu",
    "List repos for @harshhhuu", "Show GitHub repos for username harshhhuu",
    "https://github.com/harshhhuu/?tab=repositories",
  ]) {
    const sql = await nlpEngine.generateSql(prompt, []);
    assert.match(sql, /FROM github\.public_repositories\s+WHERE owner = 'harshhhuu'/);
    assert.doesNotMatch(sql, /LIMIT/);
  }
  await assert.rejects(nlpEngine.generateSql("Show GitHub repositories", []), /profile URL/);
});

test("repository queries follow pagination and sort before limiting", async () => {
  const {runRepos,repoSql}=await import("../src/services/integrations/PublicRepos.js");
  let calls=0;
  const result=await runRepos(repoSql("Top 1 GitHub repos for @octocat by stars").slice(0,-1),async url=>{
    calls++;
    assert.equal(String(url),"https://api.github.com/users/octocat/repos?type=owner&per_page=100&page="+calls);
    return Response.json([{name:"repo"+calls,stargazers_count:calls}],calls===1?{headers:{Link:'<next>; rel="next"'}}:{});
  });
  assert.equal(calls,2);
  assert.deepEqual(result.rows.map(r=>r.name),["repo2"]);
});
