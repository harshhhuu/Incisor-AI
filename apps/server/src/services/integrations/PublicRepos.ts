export const publicRepos = {
  name: "github.public_repositories",
  columns: [
    "name",
    "language",
    "stargazers_count",
    "html_url",
    "updated_at",
    "description",
    "owner",
  ].map((name) => ({
    name,
    type: name === "stargazers_count" ? "INTEGER" : "TEXT",
  })),
};

export function wantsRepos(text: string) {
  if (
    /\b(commits?|issues?|pull requests?|branches|contributors)\b/i.test(
      text.replace(/github\.com\/[\w-]+/gi, ""),
    )
  )
    return false;
  return /\bgithub\.com\/|\b(?:repos?|repositories|repository)\s+(?:by|for|from|of)\b|(?:github|@).*\b(?:repos?|repositories|repository)\b|\b(?:repos?|repositories|repository)\b.*(?:github|@)/i.test(
    text,
  );
}

const validLogin = /^(?!.*--)[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i;
export function repoSql(text: string) {
  const url = text.match(/\bgithub\.com\/([^\s/?#]+)(?:\/([^\s?#]*))?/i);
  const owner = (
    url
      ? url[1]
      : (text.match(/@([\w-]+)/)?.[1] ??
        text.match(
          /\b(?:profile|username|user|owner|organization)\b(?:\s*[:=-]\s*|\s+is\s+|\s+)["']?([\w-]+)/i,
        )?.[1] ??
        text.match(/\b(?:from|by|of|for)\s+(?:github\s+)?([\w-]+)/i)?.[1] ??
        text.match(/\b([\w-]+)['’]s\s+(?:github\s+)?repo/i)?.[1])
  )?.replace(/[.,)]$/, "");
  if (
    !owner ||
    !validLogin.test(owner) ||
    url?.[2] ||
    (!url && /^(this|the|github|my|a|profile)$/i.test(owner))
  )
    throw new Error(
      "Provide a GitHub profile URL like https://github.com/octocat or @octocat.",
    );
  if (/\bprivate\b/i.test(text))
    throw new Error("Only public GitHub repositories are available.");
  const limit = text.match(/\b(?:first|top|latest|limit)\s+(\d+)/i)?.[1];
  const sort = /\bstars?\b/i.test(text) ? "stargazers_count" : "updated_at";
  return (
    "SELECT name, language, stargazers_count, html_url, updated_at, description\nFROM github.public_repositories\nWHERE owner = '" +
    owner +
    "'\nORDER BY " +
    sort +
    " DESC" +
    (limit ? " LIMIT " + limit : "") +
    ";"
  );
}

// Only a validated account name goes to GitHub. SQL and credentials stay local.
export async function runRepos(sql: string, request: typeof fetch = fetch) {
  const match =
    /^select\s+([\w*,\s]+?)\s+from\s+github\.public_repositories\s+where\s+owner\s*=\s*'([^']+)'(?:\s+order\s+by\s+(\w+)(?:\s+(asc|desc))?)?(?:\s+limit\s+(\d+))?$/i.exec(
      sql.trim(),
    );
  if (!match || !validLogin.test(match[2]!))
    throw new Error("Specify a GitHub owner and optional ORDER BY and LIMIT.");
  const owner = match[2]!;
  const fields = publicRepos.columns.map((c) => c.name);
  const columns =
    match[1] === "*" ? fields : match[1]!.toLowerCase().split(/\s*,\s*/);
  const sort = match[3]?.toLowerCase();
  if (
    !columns.every((c) => fields.includes(c)) ||
    (sort && !fields.includes(sort))
  )
    throw new Error("Unknown repository column. Check the schema explorer.");
  const rows: Record<string, unknown>[] = [];
  const signal = AbortSignal.timeout(30000);
  for (let page = 1; ; page++) {
    const res = await request(
      "https://api.github.com/users/" +
        owner +
        "/repos?type=owner&per_page=100&page=" +
        page,
      { signal, redirect: "error" },
    );
    if (res.status === 404)
      throw new Error("GitHub profile not found. Check the username.");
    if (res.status === 403 || res.status === 429)
      throw new Error("GitHub request limit reached. Try again later.");
    if (!res.ok) throw new Error("GitHub is unavailable. Try again later.");
    const data = (await res.json()) as Record<string, unknown>[];
    for (const repo of data) rows.push({ ...repo, owner });
    if (!res.headers.get("link")?.includes('rel="next"')) break;
  }
  if (sort)
    rows.sort((a, b) => {
      const x = a[sort] ?? "",
        y = b[sort] ?? "";
      return (
        (x < y ? -1 : x > y ? 1 : 0) *
        (match[4]?.toLowerCase() === "desc" ? -1 : 1)
      );
    });
  return {
    columns,
    rows: rows
      .slice(0, match[5] ? Number(match[5]) : undefined)
      .map((row) => Object.fromEntries(columns.map((c) => [c, row[c]]))),
  };
}
