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
};

/**
 * 仓库文件的路径特征 —— 这些走 GitHub Pages，其余走文档站。
 *   deb     dists/ pool/ keys/
 *   rpm     repodata/ Packages/（包在 Packages/ 下）
 *   apk     <arch>/APKINDEX.tar.gz 与 *.apk
 *   pacman  *.db *.db.tar.gz *.files* *.pkg.tar.zst
 */
const REPO_FILE_RE =
  /^(dists|pool|keys|repodata|Packages)\// ||
  /(^|\/)[^/]+\.(db|db\.tar\.gz|files|files\.tar\.gz|asc|fpr|pkg\.tar\.zst|rpm|deb|apk)$/ ||
  /(^|\/)APKINDEX\.tar\.gz$/;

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
    // 探针：/deb/probe/<索引路径> → 索引从 raw.githubusercontent 取
    // （只处理索引；包路径仍走映射表，才能验到 release）
    if (split.rest.startsWith('probe/') && split.rest.includes('dists/')) {
      const { repo, ref } = ECOSYSTEMS[split.eco];
      const raw = `https://raw.githubusercontent.com/${repo}/${ref}/probe/${split.rest.slice('probe/'.length)}`;
      return fetch(raw, request);
    }

    const maps = await getMaps();
    const target = (maps[split.eco] || {})[split.rest];
    if (target) {
      // 包在 release 里 → 302 到 release 资产
      return Response.redirect(target, 302);
    }

    // 没命中 → 透传：仓库文件走 Pages，文档页走站点
    // 没命中 → 透传
    const { files, docs } = ECOSYSTEMS[split.eco];
    const isDoc = split.rest === '' || !REPO_FILE_RE.test(split.rest);
    // 公钥目录走 Pages：文件小、Pages 快，且不受 cn 站（OSS）波动影响
    const base = split.rest.startsWith('keys/')
      ? ECOSYSTEMS[split.eco].pages
      : isDoc ? docs : files;
    const tail = split.rest ? `/${split.rest}` : '/';
    const url2 = `${base}${tail}${url.search}`;
    try {
      const res = await fetch(url2, request);
      // 源站偶发 5xx/超时 → 重试一次
      if (res.status >= 500) return await fetch(url2, request);
      return res;
    } catch {
      return await fetch(url2, request);
    }
  },
};
