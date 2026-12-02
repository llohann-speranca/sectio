// Pull REST routes and MCP tool names out of source text.

export type RouteRef = {
  file: string;
  path: string;
};

export function routeKey(route: RouteRef): string {
  return `${route.file}#${route.path}`;
}

function joinPath(prefix: string, sub: string): string {
  return [prefix, sub]
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
}

/** Reads @Controller and @Post, including a decorator split across lines. */
export function scanControllerSource(source: string, file: string): RouteRef[] {
  const lines = source.split('\n');
  const routes: RouteRef[] = [];
  let prefix = '';
  let i = 0;
  while (i < lines.length) {
    let chunk = lines[i];
    let next = i;
    if (/@(?:Controller|Post)\(/.test(chunk) && !chunk.includes(')')) {
      next = i + 1;
      while (next < lines.length && !lines[next].includes(')')) {
        chunk += lines[next];
        next += 1;
      }
      if (next < lines.length) chunk += lines[next];
    }
    const controller = chunk.match(
      /@Controller\(\s*(?:'([^']*)'|"([^"]*)")?\s*\)/,
    );
    if (controller) {
      prefix = controller[1] ?? controller[2] ?? '';
    }
    const post = chunk.match(/@Post\(\s*(?:'([^']*)'|"([^"]*)")?\s*\)/);
    if (post) {
      routes.push({
        file,
        path: joinPath(prefix, post[1] ?? post[2] ?? ''),
      });
    }
    i = next + 1;
  }
  return routes;
}

export function scanToolNames(source: string): string[] {
  return [...source.matchAll(/registerTool\(\s*'([a-z0-9_]+)'/g)].map(
    (match) => match[1],
  );
}
