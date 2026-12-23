/**
 * x-cmd 生态仓的 worker —— 把 release 里的包映射到客户端协议要求的路径。
 *
 * 为什么需要它：deb / rpm / pacman 的协议把包的位置写死成"与索引同目录"
 * （apt 的 Filename、rpm 的 location href、pacman 的 %FILENAME% 都是相对路径），
 * 而我们的约束是**下载包不进 git 仓**。两者只能靠一层映射调和：
 *
 *   客户端要 https://www.x-cmd.com/deb/pool/main/x/x-cmd/x-cmd_0.9.9_all.deb
 *   实际它在 https://github.com/x-cmd/deb/releases/download/.../x-cmd_0.9.9_all.deb
 *
 * 映射表的来源：各生态仓根下的 `packages.json`（由 CI 生成、提交进仓）：
 *
 *   {
 *     "deb": {
 *       "pool/main/x/x-cmd/x-cmd_0.9.9_all.deb":
 *         "https://github.com/x-cmd/deb/releases/download/x-cmd-0.9.9/x-cmd_0.9.9_all.deb"
 *     }
 *   }
 *
 * 查不到映射的路径 → 透传给原站（索引、文档、页面照旧）。
 */

// 各生态的根路径 → 映射表所在的仓 + 静态内容所在的 Pages
const ECOSYSTEMS: Record<string, { repo: string; ref: string; pages: string }> = {
  deb: { repo: 'x-cmd/deb', ref: 'main', pages: 'https://x-cmd.github.io/deb' },
  rpm: { repo: 'x-cmd/rpm', ref: 'main', pages: 'https://x-cmd.github.io/rpm' },
  apk: { repo: 'x-cmd/apk', ref: 'main', pages: 'https://x-cmd.github.io/apk' },
  pacman: { repo: 'x-cmd/pacman', ref: 'main', pages: 'https://x-cmd.github.io/pacman' },
};

// 映射表缓存
const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; data: Record<string, Record<string, string>> } | null = null;

async function loadMaps(): Promise<Record<string, Record<string, string>>> {
  const out: Record<string, Record<string, string>> = {};
  await Promise.all(
    Object.entries(ECOSYSTEMS).map(async ([eco, { repo, ref }]) => {
      const url = `https://raw.githubusercontent.com/${repo}/${ref}/packages.json`;
      try {
        const res = await fetch(url, { cf: { cacheTtl: 300 } } as RequestInit);
        if (!res.ok) return;
        const data = (await res.json()) as Record<string, Record<string, string>>;
        out[eco] = data[eco] || {};
      } catch {
        out[eco] = {};
      }
    }),
  );
  return out;
}

async function getMaps(): Promise<Record<string, Record<string, string>>> {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    cache = { at: Date.now(), data: await loadMaps() };
  }
  return cache.data;
}

/** 切出生态名与生态内的相对路径。 */
export function splitEco(path: string): { eco: string; rest: string } | null {
  for (const name of Object.keys(ECOSYSTEMS)) {
    if (path === `/${name}` || path.startsWith(`/${name}/`)) {
      return { eco: name, rest: path.slice(name.length + 1).replace(/^\//, '') };
    }
  }
  return null;
}

export default {
  async fetch(request: Request, env: Record<string, unknown>, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const split = splitEco(url.pathname);
    if (!split) return fetch(request);

    const maps = await getMaps();
    const target = (maps[split.eco] || {})[split.rest];
    if (target) {
      // 包在 release 里 → 302 到 release 资产
      return Response.redirect(target, 302);
    }

    // 没命中 → 透传给该生态的 GitHub Pages（索引、文档、页面）
    const { pages } = ECOSYSTEMS[split.eco];
    return fetch(`${pages}${url.pathname}${url.search}`, request);
  },
};
