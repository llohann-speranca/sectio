import * as fs from 'fs';
import * as path from 'path';
import { parityGaps } from './check';
import { scanControllerSource, scanToolNames } from './scan';
import { EXEMPT_FILES, SURFACE_FILES, VERBS } from './verbs';

const SRC = path.resolve(__dirname, '../..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      walk(full, out);
      continue;
    }
    if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      out.push(full);
    }
  }
  return out;
}

function loadTree() {
  const routes = [];
  const tools: string[] = [];
  for (const file of walk(SRC)) {
    const rel = path.relative(SRC, file).split(path.sep).join('/');
    const source = fs.readFileSync(file, 'utf8');
    if (rel.endsWith('.controller.ts')) {
      routes.push(...scanControllerSource(source, rel));
    }
    if (source.includes('registerTool(')) {
      tools.push(...scanToolNames(source));
    }
  }
  return { routes, tools };
}

describe('verb parity', () => {
  it('reads a controller decorator and a tool name', () => {
    const routes = scanControllerSource(
      `@Controller('pages')\n@Post('delete')\n@Post()\n`,
      'core/page/page.controller.ts',
    );
    expect(routes.map((route) => route.path)).toEqual(['pages/delete', 'pages']);
    expect(scanToolNames(`server.registerTool(\n  'trash_page',`)).toEqual([
      'trash_page',
    ]);
  });

  it('fails when a surface route has no tool and no exemption', () => {
    const gaps = parityGaps({
      routes: [{ file: 'core/page/page.controller.ts', path: 'pages/delete' }],
      tools: [],
      verbs: [],
      surfaceFiles: ['core/page/page.controller.ts'],
      exemptFiles: {},
    });
    expect(gaps[0]).toContain('pages/delete');
  });

  it('maps every page-facing route and every registered tool', () => {
    const { routes, tools } = loadTree();
    const gaps = parityGaps({
      routes,
      tools,
      verbs: VERBS,
      surfaceFiles: SURFACE_FILES,
      exemptFiles: EXEMPT_FILES,
    });
    expect(gaps).toEqual([]);
  });

  it('lists every tool in the English and German MCP docs', () => {
    const { tools } = loadTree();
    const root = path.resolve(SRC, '../../..');
    const english = fs.readFileSync(
      path.join(root, 'docs/leonardo/mcp.md'),
      'utf8',
    );
    const german = fs.readFileSync(path.join(root, 'docs/lt4/mcp.md'), 'utf8');
    const missing = tools.filter(
      (tool) => !english.includes('`' + tool + '`') || !german.includes('`' + tool + '`'),
    );
    expect(missing).toEqual([]);
  });
});
