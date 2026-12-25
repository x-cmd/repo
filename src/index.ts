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
const ECOSYSTEMS: Record<string, {
  repo: string
  ref: string
  /** 仓库文件（索引、包清单）的源 */
  files: string
  /** 文档页的源 */
  docs: string
  /** 公钥目录的源（GitHub Pages：文件小且稳定） */
  pages: string
}> = {
  deb: {
    repo: 'x-cmd/deb',
    ref: 'main',
    files: 'https://cn.x-cmd.com/deb',
    docs: 'https://cn.x-cmd.com/deb',
    pages: 'https://x-cmd.github.io/deb',
  },
  rpm: {
    repo: 'x-cmd/rpm',
    ref: 'main',
    files: 'https://cn.x-cmd.com/rpm',
    docs: 'https://cn.x-cmd.com/rpm',
    pages: 'https://x-cmd.github.io/rpm',
  },
  apk: {
    repo: 'x-cmd/apk',
    ref: 'main',
    files: 'https://cn.x-cmd.com/apk',
    docs: 'https://cn.x-cmd.com/apk',
    pages: 'https://x-cmd.github.io/apk',
  },
  pacman: {
    repo: 'x-cmd/pacman',
    ref: 'main',
    files: 'https://cn.x-cmd.com/pacman',
    docs: 'https://cn.x-cmd.com/pacman',
    pages: 'https://x-cmd.github.io/pacman',
  },
  // conda 频道与 asdf 索引的内容在 GitHub Pages 上；
  // worker 把它们也代理到 www.x-cmd.com/<生态>/ ⇒ 所有生态一个入口。
  // conda 频道：索引在仓里（<subdir>/repodata.json），包在 release ⇒ worker 做 302。
  // 索引直接从 raw.githubusercontent 取，不用等 Pages 发布。
  conda: {
    repo: 'x-cmd/conda-pkg',
    ref: 'main',
    files: 'https://x-cmd.github.io/conda-pkg',
    docs: 'https://x-cmd.github.io/conda-pkg',
    pages: 'https://x-cmd.github.io/conda-pkg',
  },
  asdf: {
    repo: 'x-cmd/asdf-pkg',
    ref: 'main',
    files: 'https://x-cmd.github.io/asdf-pkg',
    docs: 'https://x-cmd.github.io/asdf-pkg',
    pages: 'https://x-cmd.github.io/asdf-pkg',
  },
};

/**
 * 仓库文件的路径特征 —— 这些走 GitHub Pages，其余走文档站。
 *   deb     dists/ pool/ keys/
 *   rpm     repodata/ Packages/（包在 Packages/ 下）
 *   apk     <arch>/APKINDEX.tar.gz 与 *.apk
 *   pacman  *.db *.db.tar.gz *.files* *.pkg.tar.zst
 */
/**
 * 仓库文件的路径特征 —— 这些走仓（cn 站 / Pages），其余走文档页。
 *   deb     dists/ pool/ keys/
 *   rpm     repodata/ Packages/（包在 Packages/ 下）
 *   apk     <arch>/APKINDEX.tar.gz 与 *.apk
 *   pacman  *.db *.db.tar.gz *.files* *.pkg.tar.zst
 *
 * 注意：三条规则必须**合成一个正则**。写成 `/a/ || /b/ || /c/` 的话，
 * `||` 返回的是第一个操作数（不是布尔）⇒ 后两条规则静默失效。
 */
const REPO_FILE_RE = new RegExp(
  [
    /^(dists|pool|keys|repodata|Packages|meta)\//.source,
    /(^|\/)[^/]+\.(db|db\.tar\.gz|files|files\.tar\.gz|asc|fpr|pkg\.tar\.zst|rpm|deb|apk|conda)$/.source,
    /(^|\/)APKINDEX\.tar\.gz$/.source,
    /(^|\/)repodata\.json(\.zst)?$/.source,
  ].join('|'),
);

/** 索引类路径：客户端每次都要看到最新的 ⇒ 短缓存 */
function isIndexPath(rest: string): boolean {
  return (
    /(^|\/)(repodata\.json(\.zst)?|current_repodata\.json|Packages(\.gz)?|APKINDEX\.tar\.gz|Release|InRelease|repomd\.xml)$/.test(rest)
  );
}

/** 这条路径是仓里的文件（索引/包/公钥），还是文档页？ */
export function isRepoFile(rest: string): boolean {
  return REPO_FILE_RE.test(rest);
}

import { ECOS, renderLanding, renderNotFound } from './landing.ts';

/** 落地页：路径段 → 页面元信息 */
const LANDING = Object.fromEntries(ECOS.map((e) => [e.id, e]));

// 映射表缓存
const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; data: Record<string, Record<string, string>> } | null = null;

async function loadMaps(): Promise<Record<string, Record<string, string>>> {
  const out: Record<string, Record<string, string>> = {};
  await Promise.all(
    Object.entries(ECOSYSTEMS).map(async ([eco, { repo, ref }]) => {
      const url = `https://raw.githubusercontent.com/${repo}/${ref}/packages.json`;
      try {
        // 超时兜底：拉不到映射表也要把页面渲染出来（包列表会空，但页面不挂）
        const res = await fetch(url, {
          cf: { cacheTtl: 300 },
          signal: AbortSignal.timeout(8000),
        } as RequestInit);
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

/**
 * 切出生态名与生态内的相对路径。
 *
 * 注意：要认**落地页表里的全部生态**（含 brew/scoop/conda/asdf）——
 * 它们没有仓（没有 packages.json、没有索引），但有落地页。
 * 早先只认 ECOSYSTEMS 的四个 ⇒ 这几个路径直接被判为"不是生态"而原样透传，
 * 请求落到站点（表现为"路由建了却不接管"）。
 */
export function splitEco(path: string): { eco: string; rest: string } | null {
  const ecos = new Set([...Object.keys(ECOSYSTEMS), ...Object.keys(LANDING)]);
  for (const name of ecos) {
    if (path === `/${name}` || path.startsWith(`/${name}/`)) {
      return { eco: name, rest: path.slice(name.length + 1).replace(/^\//, '') };
    }
  }
  return null;
}

export default {
  async fetch(request: Request, env: Record<string, unknown>, ctx: ExecutionContext) {
    const url = new URL(request.url);

    // sitemap：仓里 public/ 下的静态文件（每个生态一份 + 一份总表）
    const assets = env.ASSETS as { fetch: (input: RequestInfo) => Promise<Response> } | undefined;
    if (assets && /^\/(?:[a-z]+\/)?sitemap(?:-eco)?\.xml$/.test(url.pathname)) {
      const key = url.pathname === '/sitemap.xml' ? '/sitemap-eco.xml' : url.pathname;
      const hit = await assets.fetch(new Request(new URL(key, url.origin).toString()));
      if (hit.ok) return hit;
    }

    const split = splitEco(url.pathname);
    if (!split) return fetch(request);

    const maps = await getMaps();

    // 落地页：/apk、/apk/ …… 由 worker 渲染（数据来自该生态的索引）
    const landing = LANDING[split.eco];
    if (landing && landing.enabled !== false && (split.rest === '' || split.rest === '/')) {
      const html = renderLanding(landing, maps[split.eco] || {});
      return new Response(html, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=60',
          'x-worker': 'x-repo',
        },
      });
    }

    // 这个生态没有仓（brew/scoop/conda/asdf）⇒ 子路径是我们自己的 404
    if (!ECOSYSTEMS[split.eco]) {
      return new Response(renderNotFound(split.eco), {
        status: 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }

    const target = (maps[split.eco] || {})[split.rest];
    if (target) {
      // 包在 release 里 → 302 到 release 资产
      return Response.redirect(target, 302);
    }

    // 没命中 → 透传：文档页走站点，仓库文件先走 cn 站（OSS），404 再回退 Pages。
    // 两个源各管一部分：cn 站有 dists/repodata，有的仓只在 Pages 上有 db/公钥 ——
    // 与其把「谁在哪」写死，不如 404 就换另一个源。
    const { files, docs, pages } = ECOSYSTEMS[split.eco];
    const isDoc = split.rest === '' || !isRepoFile(split.rest);
    const bases = split.rest.startsWith('keys/')
      ? [pages, files]                    // 公钥：Pages 优先（文件小、快、不受 OSS 波动影响）
      : isDoc
        ? [docs, pages]                   // 文档页：cn 站优先，Pages 兜底（cn 没开这个生态的文档时）
        : [pages, files];                 // 仓文件（索引/包）：**Pages 优先** —— 仓才是事实源，
                                          // cn 站上的那份是旧快照，索引滞后会让客户端找不到新包
    const tail = split.rest ? `/${split.rest}` : '/';

    let last: Response | null = null;
    for (const base of bases) {
      const url2 = `${base}${tail}${url.search}`;
      try {
        // 缓存 TTL 由 worker 定，不跟源站（Pages 的 max-age=600 ⇒ 索引更新要等 10 分钟）
        // 签名文件（.sig/.asc/.gpg/.adb）不常变 ⇒ 缓存久一点
        // （不然 pacman 第一次下 .sig 会卡在冷回源上）
        const ttl = isIndexPath(split.rest) ? 60 : 3600;
        let res = await fetch(url2, request, {
          cf: { cacheTtl: ttl, cacheEverything: true },
        } as RequestInit);
        // 源站偶发 5xx/超时 → 重试一次
        if (res.status >= 500) res = await fetch(url2, request);
        last = res;
        if (res.status === 404 && base !== bases[bases.length - 1]) continue;
        // 索引要尽快更新（客户端每次都读它）；包体大且不变 ⇒ 缓存久一点
        if (res.ok && !res.headers.get('x-worker')) {
          const out = new Response(res.body, res);
          out.headers.set(
            'cache-control',
            isIndexPath(split.rest) ? 'public, max-age=60' : 'public, max-age=3600',
          );
          return out;
        }
        return res;
      } catch {
        continue;
      }
    }
    return last ?? new Response('not found', { status: 404 });
  },
};
