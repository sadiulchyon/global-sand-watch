// robots.txt as it applies to Claude-User, mirroring tools/press/robots.py (RFC 9309): the group naming Claude-User,
// otherwise the "*" group; the longest matching rule wins and allow wins a tie.
export function parseRobots(text) {
  const groups = new Map(); let agents = [], inRules = false;
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.split('#')[0].trim(), at = line.indexOf(':');
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
    if (key === 'user-agent') {
      if (inRules) { agents = []; inRules = false; }
      const name = value.toLowerCase(); agents.push(name); if (!groups.has(name)) groups.set(name, []);
    } else if ((key === 'allow' || key === 'disallow') && agents.length) {
      inRules = true;
      if (value) for (const a of agents) groups.get(a).push({allow: key === 'allow', pattern: value});
    }
  }
  return groups;
}

// Name of the group that closes this URL to Claude-User, or null if it may be read.
export function closedBy(groups, url) {
  const u = new URL(url), target = u.pathname + u.search, name = groups.has('claude-user') ? 'claude-user' : '*';
  let best = {length: -1, allow: true};
  for (const {allow, pattern} of groups.get(name) || []) {
    const anchored = pattern.endsWith('$'), body = anchored ? pattern.slice(0, -1) : pattern;
    const source = '^' + body.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : '');
    if (new RegExp(source).test(target) && (pattern.length > best.length || (pattern.length === best.length && allow))) best = {length: pattern.length, allow};
  }
  return best.allow ? null : name;
}

// Reason not to read the URL, or null. A missing robots.txt (404 or 410) closes nothing; one that cannot be read
// (any other failure, or a web page served in its place) is treated as closed, since this collector runs unattended.
const cache = new Map();
export async function robotsReason(url) {
  const origin = new URL(url).origin;
  if (!cache.has(origin)) cache.set(origin, (async () => {
    try {
      const res = await fetch(`${origin}/robots.txt`, {headers: {'User-Agent': 'Mozilla/5.0 (compatible; GlobalSandWatch/1.0)'}, signal: AbortSignal.timeout(20000)});
      if (res.status === 404 || res.status === 410) return parseRobots('');
      if (!res.ok) return null;
      const text = (await res.text()).slice(0, 600000);
      return text.trimStart().startsWith('<') ? null : parseRobots(text);
    } catch { return null; }
  })());
  const groups = await cache.get(origin);
  if (!groups) return 'robots.txt could not be read';
  const name = closedBy(groups, url);
  return name ? `robots.txt "${name}" group disallows the page` : null;
}
