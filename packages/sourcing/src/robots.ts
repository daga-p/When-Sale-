import type { Fetcher } from './ports';

interface Rule {
  allow: boolean;
  path: string;
}

/** Parses robots.txt into the rules that apply to our crawler, falling back to the "*" group. */
export function parseRobots(text: string, agent: string): Rule[] {
  const groups = new Map<string, Rule[]>();
  let current: string[] = [];
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent') {
      if (!lastWasAgent) current = [];
      current.push(value.toLowerCase());
      for (const name of current) if (!groups.has(name)) groups.set(name, []);
      lastWasAgent = true;
    } else if (field === 'allow' || field === 'disallow') {
      lastWasAgent = false;
      if (value === '' && field === 'disallow') continue;
      for (const name of current) groups.get(name)?.push({ allow: field === 'allow', path: value });
    } else {
      lastWasAgent = false;
    }
  }
  const own = [...groups.keys()].find((name) => name !== '*' && agent.toLowerCase().includes(name));
  return groups.get(own ?? '*') ?? [];
}

function pathMatches(rulePath: string, path: string): boolean {
  const anchored = rulePath.endsWith('$');
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const pattern = body
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${pattern}${anchored ? '$' : ''}`).test(path);
}

/** The longest matching rule wins, and "allow" wins a tie, as in the robots standard. */
export function isAllowed(rules: Rule[], path: string): boolean {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!pathMatches(rule.path, path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}

/** Remembers each site's robots rules for the length of one run. */
export class RobotsCache {
  private readonly rules = new Map<string, Promise<Rule[] | 'unreachable'>>();

  constructor(
    private readonly fetcher: Fetcher,
    private readonly agent: string,
  ) {}

  async allows(url: string): Promise<boolean> {
    const target = new URL(url);
    const origin = target.origin;
    let pending = this.rules.get(origin);
    if (!pending) {
      pending = this.fetcher
        .get(`${origin}/robots.txt`)
        .then((result) => {
          if (result.ok) return parseRobots(result.text, this.agent);
          // No robots file means no restrictions. A server error means "stay away for now".
          return result.status >= 500 ? ('unreachable' as const) : [];
        })
        .catch(() => 'unreachable' as const);
      this.rules.set(origin, pending);
    }
    const rules = await pending;
    if (rules === 'unreachable') return false;
    return isAllowed(rules, target.pathname + target.search);
  }
}
