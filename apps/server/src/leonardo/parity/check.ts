// Fail closed: every POST is mapped or has a written exemption, and every
// MCP tool is listed on both sides or has a written exemption.
import { RouteRef, routeKey } from './scan';

export type VerbEntry = {
  verb: string;
  ui?: string;
  agent?: string;
  exempt?: string;
};

const MIN_EXEMPT = 40;

export function parityGaps(input: {
  routes: RouteRef[];
  tools: string[];
  verbs: VerbEntry[];
  surfaceFiles: string[];
  exemptFiles: Record<string, string>;
}): string[] {
  const problems: string[] = [];
  const surface = new Set(input.surfaceFiles);
  const byUi = new Map<string, VerbEntry[]>();
  for (const verb of input.verbs) {
    if (!verb.ui) continue;
    const list = byUi.get(verb.ui) ?? [];
    list.push(verb);
    byUi.set(verb.ui, list);
  }
  const agents = new Set(
    input.verbs.map((verb) => verb.agent).filter((name): name is string => !!name),
  );

  for (const route of input.routes) {
    const key = routeKey(route);
    const mapped = byUi.get(key) ?? [];
    if (surface.has(route.file)) {
      const covered = mapped.some(
        (verb) => verb.agent || (verb.exempt && verb.exempt.length >= MIN_EXEMPT),
      );
      if (!covered) {
        problems.push(`${key} has no agent tool and no written exemption`);
      }
      for (const verb of mapped) {
        if (!verb.agent && !(verb.exempt && verb.exempt.length >= MIN_EXEMPT)) {
          problems.push(`${key} exemption is missing or shorter than ${MIN_EXEMPT}`);
        }
      }
      continue;
    }
    const reason = input.exemptFiles[route.file];
    if (mapped.some((verb) => verb.agent)) continue;
    if (!reason || reason.length < MIN_EXEMPT) {
      problems.push(`${key} is not on the agent surface and has no file exemption`);
    }
  }

  for (const tool of input.tools) {
    if (!agents.has(tool)) {
      problems.push(`tool ${tool} is not in the verb manifest`);
    }
  }
  for (const verb of input.verbs) {
    if (!verb.agent) continue;
    if (!input.tools.includes(verb.agent)) {
      problems.push(`manifest tool ${verb.agent} is not registered`);
    }
    if (!verb.ui && !(verb.exempt && verb.exempt.length >= MIN_EXEMPT)) {
      problems.push(`tool ${verb.agent} has no UI route and no written exemption`);
    }
  }
  return problems;
}
