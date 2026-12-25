/**
 * 生态落地页 —— worker 直接渲染，数据来自各生态仓的 packages.json。
 *
 * 为什么由 worker 渲染而不是静态文件：
 *   落地页上要写的「现在能装哪些包、什么版本」，本来就躺在各生态的索引里
 *   （packages.json 由 CI 生成、随包发布）。让 worker 在请求时读一次，
 *   页面就永远跟索引一致 —— 不用「改了包还要记得改页面」。
 *
 * 形态是**产品页**而不是文档页：hero → 装法 → 能装什么 → 其它生态 → FAQ。
 */

export interface EcoMeta {
  /** 是否上线（deb/rpm 先不开：保持站点的现有文档页） */
  enabled?: boolean;
  /** 生态 id（路径段） */
  id: string;
  /** 页面标题 */
  title: string;
  /** 一句话 */
  tagline: string;
  /** 装它的系统 */
  os: string;
  /** 安装命令（逐行） */
  install: string[];
  /** 其它装法（可选）：[名字, 命令行] */
  alt?: [string, string[]][];
  /** 文档页（站内） */
  docs?: string;
  /** 源/仓地址 */
  source?: string;
  /** 公钥地址 */
  key?: string;
  /** 手工列出的包（没有 packages.json 的生态用） */
  packages?: [string, string][];
  /** FAQ：问题 → 答案 */
  faq?: [string, string][];
}

/** 各生态的落地页元信息 */
export const ECOS: EcoMeta[] = [
  {
    id: 'deb',
    enabled: false,
    title: 'x-cmd · Debian / Ubuntu',
    tagline: '官方 APT 仓库：x-cmd 本体，加上几个好用的命令行工具。',
    os: 'Debian · Ubuntu',
    install: [
      'echo "deb [trusted=yes] https://www.x-cmd.com/deb/ stable main" \\',
      '  | sudo tee /etc/apt/sources.list.d/x-cmd.list',
      'sudo apt update',
      'sudo apt install -y x-cmd',
    ],
    alt: [
      ['装别的包', ['sudo apt install -y spinip token-actuary zhhz']],
      ['指定版本', ['sudo apt install -y spinip=0.3.0']],
    ],
    docs: 'https://www.x-cmd.com/deb/docs/0-install/cn.md',
    source: 'https://github.com/x-cmd/deb',
    key: 'https://www.x-cmd.com/deb/keys/x-cmd-official-signkey.asc',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        '要加 [trusted=yes] 吗？',
        '目前要：仓库还没用官方私钥签名（私钥只在 CI 里），apt 会拒签未知的签名。签名上线后这个参数可以去掉。',
      ],
      [
        '自己怎么核对包？',
        '从索引里取 SHA-256，下载 .deb 后 sha256sum -c 比对，再 apt install ./xxx.deb。',
      ],
    ],
  },
  {
    id: 'rpm',
    enabled: false,
    title: 'x-cmd · Rocky / RHEL / Fedora',
    tagline: '官方 RPM 仓库：dnf 一行装上。',
    os: 'Rocky · RHEL · Fedora',
    install: [
      'sudo curl -fsSL https://www.x-cmd.com/rpm/x-cmd.repo \\',
      '  -o /etc/yum.repos.d/x-cmd.repo',
      'sudo dnf install -y x-cmd',
    ],
    alt: [
      ['装别的包', ['sudo dnf install -y spinip token-actuary zhhz']],
      ['指定版本', ['sudo dnf install -y spinip-0.3.0-1.x86_64']],
    ],
    docs: 'https://www.x-cmd.com/rpm/docs/0-install/cn.md',
    source: 'https://github.com/x-cmd/rpm',
    key: 'https://www.x-cmd.com/rpm/keys/x-cmd-official-signkey.asc',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        '要签名吗？',
        '当前仓库未签名，dnf 会提示 gpgcheck 被跳过（gpgcheck=0）。',
      ],
    ],
  },
  {
    id: 'apk',
    title: 'x-cmd · Alpine',
    tagline: '官方 APK 仓库。Alpine 原生，不用装 glibc 兼容层。',
    os: 'Alpine Linux',
    install: [
      '# 1. 装公钥（文件名必须与仓库里的一致 —— apk 按文件名找 key）',
      'mkdir -p /etc/apk/keys',
      'wget -O /etc/apk/keys/x-cmd-official-signkey.rsa.pub \\',
      '  https://www.x-cmd.com/apk/keys/x-cmd-official-signkey.rsa.pub',
      '',
      '# 2. 加源',
      'echo "https://www.x-cmd.com/apk/" >> /etc/apk/repositories',
      '',
      '# 3. 刷新索引（索引已签名，不需要 --allow-untrusted）',
      'apk update',
      '',
      '# 4. 装',
      'apk add x-cmd',
    ],
    alt: [
      ['装别的包', ['apk add spinip token-actuary zhhz']],
      ['指定版本', ['apk add spinip=0.3.0-r0']],
    ],
    docs: 'https://www.x-cmd.com/apk/docs/0-install/cn.md',
    source: 'https://github.com/x-cmd/apk',
    key: 'https://www.x-cmd.com/apk/keys/x-cmd-official-signkey.rsa.pub',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        '要加 --allow-untrusted 吗？',
        '不用。仓库发的是 v3 索引，而且索引是签过名的 —— 公钥在 keys/ 里，客户端下载后即可验证。',
      ],
      [
        '支持哪些 Alpine 版本？',
        '3.23 及以上（apk-tools 3.x）。3.19–3.22 的 apk-tools 2.x 只认 v2 索引，用不了本仓库。',
      ],
      [
        '需要 sudo 吗？',
        '不需要 —— Alpine 默认就是 root。镜像自带 wget，也不需要 curl。',
      ],
      [
        '支持哪些架构？',
        'x86_64、aarch64、armv7、armhf、ppc64le、riscv64、s390x、noarch。',
      ],
    ],
  },
  {
    id: 'pacman',
    title: 'x-cmd · Arch Linux',
    tagline: '官方 pacman 仓库。arch 系一条 pacman.conf 就完事。',
    os: 'Arch Linux',
    install: [
      'echo "[x-cmd]" | sudo tee /etc/pacman.conf',
      'echo "Server = https://www.x-cmd.com/pacman/" | sudo tee -a /etc/pacman.conf',
      'sudo pacman -Sy',
      'sudo pacman -S x-cmd',
    ],
    alt: [['只装别的包', ['sudo pacman -S spinip token-actuary zhhz']]],
    docs: 'https://www.x-cmd.com/pacman/docs/0-install/cn.md',
    source: 'https://github.com/x-cmd/pacman',
    key: 'https://www.x-cmd.com/pacman/keys/x-cmd-official-signkey.asc',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        '为什么只有 x86_64？',
        'pacman 的数据库一个包名只保留一个版本条目，同名不同架构会互相覆盖。所以这个生态先只发 x86_64；aarch64 请用 conda 频道。',
      ],
      [
        '要签名吗？',
        '当前仓库未签名，客户端设 SigLevel = Never 即可。',
      ],
    ],
  },
  {
    id: 'brew',
    title: 'x-cmd · Homebrew',
    tagline: '官方 tap。macOS 与 Linux 上 brew install 就有了。',
    os: 'macOS · Linux',
    install: [
      'brew tap x-cmd/pkg https://github.com/x-cmd/homebrew-pkg',
      'brew install x-cmd/pkg/x-cmd',
    ],
    alt: [
      ['装别的包', ['brew install x-cmd/pkg/spinip']],
      ['国内加速', ['brew tap x-cmd/pkg https://gitee.com/x-cmd/homebrew-pkg']],
    ],
    source: 'https://github.com/x-cmd/homebrew-pkg',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        '会要我装 Xcode 吗？',
        '配方里带预编译产物，Homebrew 仍会走一次构建流程来打包 —— 机器上没有 Command Line Tools 时会失败。装好 CLT 即可（xcode-select --install）。',
      ],
    ],
  },
  {
    id: 'scoop',
    title: 'x-cmd · Scoop',
    tagline: '官方 bucket。Windows 上不用管理员权限。',
    os: 'Windows',
    install: [
      'scoop bucket add x-cmd https://github.com/x-cmd/scoop-pkg',
      'scoop install x-cmd',
    ],
    alt: [['装别的包', ['scoop install spinip token-actuary zhhz']]],
    source: 'https://github.com/x-cmd/scoop-pkg',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
  },
  {
    id: 'conda',
    title: 'x-cmd · conda / pixi',
    tagline: '一个频道，四家客户端：conda、mamba、micromamba、pixi 都认。',
    os: '全平台',
    install: [
      'pixi global install -c https://x-cmd.com/conda/ x-cmd',
      '# 或者',
      'conda install -c https://x-cmd.com/conda/ x-cmd',
    ],
    alt: [
      ['装进一个环境', ['conda create -y -p ./env -c https://x-cmd.com/conda/ x-cmd']],
      ['micromamba', ['micromamba create -y -p ./env -c https://x-cmd.com/conda/ x-cmd']],
    ],
    source: 'https://github.com/x-cmd/conda-pkg',
    docs: 'https://www.x-cmd.com/conda/',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        'www 与不带 www 的域名都能用吗？',
        '都能。频道在 https://x-cmd.com/conda/ 与 https://www.x-cmd.com/conda/ 都可用 —— worker 直接服务不带 www 的那个。',
      ],
      [
        '会碰我的 conda-forge 依赖树吗？',
        '不会。这些包 depends 为空，不引入任何依赖，也不降级你已有的包。',
      ],
    ],
  },
  {
    id: 'asdf',
    title: 'x-cmd · asdf',
    tagline: '一个插件仓管所有工具：加一次，装多个。',
    os: '全平台',
    install: [
      'asdf plugin add x-cmd https://github.com/x-cmd/asdf-pkg',
      '~/.asdf/plugins/x-cmd/bin/plugin-link',
      'asdf install x-cmd latest',
    ],
    alt: [
      ['装别的工具', ['asdf install spinip 0.4.1', 'asdf install token-actuary 0.1.2']],
      ['不用记版本号', ['asdf install spinip latest']],
    ],
    source: 'https://github.com/x-cmd/asdf-pkg',
    packages: [['x-cmd', '0.9.9'], ['spinip', '0.4.1'], ['token-actuary', '0.1.2'], ['zhhz', '0.8.4']],
    faq: [
      [
        '为什么要第二条 plugin-link？',
        'asdf 的插件是一个目录，不是一个仓；一个仓里的多个工具要都能装，就得给每个工具一个指向同一仓的链接。而 asdf plugin add 只 clone、不跑插件脚本，也没有 add 之后的钩子 —— 这一步只能我们自己来。',
      ],
    ],
  },
];

/** 从协议路径 / release URL 里推出包名与版本 */
export function guessPkg(path: string): { name: string; version: string } | null {
  const base = path.split('/').pop() || '';
  const m =
    base.match(/^(.+?)_(\d[\w.+]*?)_(?:amd64|arm64|armhf|i386|all|x86_64|aarch64)\./) ||
    base.match(/^(.+?)-(\d[\w.+]*?)-1\.(?:x86_64|aarch64|arm64|noarch)\./) ||
    base.match(/^(.+?)-(\d[\w.+]*?)-r0-/) ||
    base.match(/^(.+?)-(\d[\w.+]*?)\.(?:tar\.xz|zip|conda|tar\.gz)$/);
  if (!m) return null;
  return { name: m[1], version: m[2] };
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CSS = `
:root{
  --bg:#ffffff; --fg:#10151b; --muted:#5b6672; --line:#e4e8ed; --card:#f7f9fb;
  --accent:#1f6feb; --accent-soft:rgba(31,111,235,.10); --shadow:0 1px 2px rgba(16,21,27,.05),0 8px 24px rgba(16,21,27,.06);
}
@media (prefers-color-scheme:dark){
  :root{ --bg:#0d1117; --fg:#e6edf3; --muted:#919dab; --line:#232b34; --card:#151b22;
         --accent:#4d94ff; --accent-soft:rgba(77,148,255,.14); --shadow:0 1px 2px rgba(0,0,0,.4),0 10px 30px rgba(0,0,0,.35); }
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);
  font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Roboto,sans-serif;
  -webkit-font-smoothing:antialiased}
.wrap{max-width:920px;margin:0 auto;padding:0 1.25rem}

/* hero */
.hero{padding:4.2rem 0 2.6rem;border-bottom:1px solid var(--line);
  background:linear-gradient(180deg,var(--accent-soft),transparent 70%)}
.eyebrow{font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);font-weight:600;margin-bottom:.7rem}
h1{margin:0;font-size:clamp(2rem,5vw,3rem);line-height:1.12;letter-spacing:-.02em;font-weight:680}
.lede{margin:.9rem 0 0;font-size:1.12rem;color:var(--muted);max-width:44em}
.badges{margin-top:1.3rem;display:flex;flex-wrap:wrap;gap:.45rem}
.badge{font-size:.78rem;color:var(--muted);border:1px solid var(--line);background:var(--card);
  border-radius:999px;padding:.16rem .62rem}

section{padding:2.6rem 0}
h2{margin:0 0 1rem;font-size:1.28rem;letter-spacing:-.01em;font-weight:640}
p{margin:0 0 1rem}

/* code */
.code{position:relative;background:var(--card);border:1px solid var(--line);border-radius:12px;
  box-shadow:var(--shadow);overflow:hidden}
.code pre{margin:0;padding:1.05rem 1.15rem;overflow-x:auto;
  font:13px/1.75 ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace}
.copy{position:absolute;top:.55rem;right:.55rem;font:inherit;font-size:.74rem;color:var(--muted);
  background:var(--bg);border:1px solid var(--line);border-radius:7px;padding:.2rem .55rem;cursor:pointer}
.copy:hover{color:var(--fg);border-color:var(--muted)}
.tabs{display:flex;gap:.35rem;margin-bottom:.6rem;flex-wrap:wrap}
.tab{font:inherit;font-size:.84rem;color:var(--muted);background:var(--card);border:1px solid var(--line);
  border-radius:999px;padding:.24rem .7rem;cursor:pointer}
.tab[aria-selected="true"]{color:var(--fg);border-color:var(--accent);background:var(--accent-soft)}

/* packages */
.pkgs{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}
.pkg{border:1px solid var(--line);border-radius:11px;background:var(--card);padding:.85rem 1rem}
.pkg b{font-weight:620}
.pkg .v{display:block;margin-top:.15rem;font-size:.85rem;color:var(--muted)}

/* ecosystems */
.eco{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fill,minmax(215px,1fr))}
.eco a{display:block;border:1px solid var(--line);border-radius:11px;padding:.8rem .95rem;
  text-decoration:none;color:inherit;background:var(--card);transition:border-color .15s,transform .15s}
.eco a:hover{border-color:var(--accent);transform:translateY(-1px)}
.eco b{font-weight:620}
.eco span{display:block;color:var(--muted);font-size:.85rem;margin-top:.1rem}

/* faq */
details{border:1px solid var(--line);border-radius:11px;padding:.7rem .95rem;margin-bottom:.5rem;background:var(--card)}
summary{cursor:pointer;font-weight:600;list-style:none}
summary::-webkit-details-marker{display:none}
summary::before{content:"＋";color:var(--muted);margin-right:.55rem;font-weight:400}
details[open] summary::before{content:"－"}
details p{margin:.7rem 0 0;color:var(--muted);font-size:.95rem}

footer{border-top:1px solid var(--line);padding:1.6rem 0 3rem;color:var(--muted);font-size:.88rem}
footer a{color:inherit}
.links{display:flex;gap:1rem;flex-wrap:wrap}
.note{font-size:.86rem;color:var(--muted)}
@media (max-width:560px){ .hero{padding:3rem 0 2rem} }
`;

/** 落地页 HTML */
export function renderLanding(eco: EcoMeta, maps: Record<string, string>): string {
  // 兜底列表（静态） + 映射表（动态，能拉到就以它为准 —— 永远跟索引一致）
  const pkgs = new Map<string, Set<string>>();
  for (const [name, version] of eco.packages || []) {
    if (!pkgs.has(name)) pkgs.set(name, new Set());
    pkgs.get(name)!.add(version);
  }
  for (const path of Object.keys(maps)) {
    const g = guessPkg(path);
    if (!g) continue;
    if (!pkgs.has(g.name)) pkgs.set(g.name, new Set());
    pkgs.get(g.name)!.add(g.version);
  }
  const pkgCards = [...pkgs.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, versions]) => {
      const vs = [...versions].sort().reverse().join(' · ');
      return `<div class="pkg"><b>${esc(name)}</b><span class="v">${esc(vs)}</span></div>`;
    })
    .join('\n');

  const others = ECOS.filter((e) => e.id !== eco.id)
    .map(
      (e) =>
        `<a href="/${e.id}/"><b>${esc(e.id)}</b><span>${esc(e.os)}</span></a>`,
    )
    .join('\n');

  const faq = (eco.faq || [])
    .map(
      ([q, a]) =>
        `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`,
    )
    .join('\n');

  const altTabs = (eco.alt || [])
    .map(
      ([label], i) =>
        `<button class="tab" role="tab" aria-selected="${i === 0}" data-i="${i}">${esc(label)}</button>`,
    )
    .join('');

  const altBlocks = (eco.alt || [])
    .map(
      ([, lines], i) =>
        `<div class="code" data-alt="${i}" ${i === 0 ? '' : 'hidden'}><pre><code>${esc(
          lines.join('\n'),
        )}</code></div>`,
    )
    .join('\n');

  // 结构化数据：SoftwareApplication + FAQPage
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: eco.id,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: eco.os,
        description: eco.tagline,
        url: `https://www.x-cmd.com/${eco.id}/`,
        softwareVersion: [...pkgs.entries()][0]?.[1] ? [...[...pkgs.values()][0]][0] : '',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        install: eco.install.join('\n'),
        author: { '@type': 'Organization', name: 'x-cmd', url: 'https://www.x-cmd.com/' },
      },
      ...(eco.faq && eco.faq.length
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: eco.faq.map(([q, a]) => ({
                '@type': 'Question',
                name: q,
                acceptedAnswer: { '@type': 'Answer', text: a },
              })),
            },
          ]
        : []),
    ],
  };

  return `<!doctype html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(eco.title)} · x-cmd 官方仓库</title>
<meta name="description" content="${esc(eco.tagline)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="https://www.x-cmd.com/${eco.id}/">

<!-- Open Graph / Twitter -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="x-cmd">
<meta property="og:title" content="${esc(eco.title)} · x-cmd 官方仓库">
<meta property="og:description" content="${esc(eco.tagline)}">
<meta property="og:url" content="https://www.x-cmd.com/${eco.id}/">
<meta property="og:image" content="https://www.x-cmd.com/icons/apple-touch-120x120.png">
<meta property="og:locale" content="zh_CN">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(eco.title)} · x-cmd 官方仓库">
<meta name="twitter:description" content="${esc(eco.tagline)}">
<meta name="twitter:image" content="https://www.x-cmd.com/og.png">
<style>${CSS}</style>
</head>
<body>
<div class="hero"><div class="wrap">
  <div class="eyebrow">x-cmd · 官方包仓库</div>
  <h1>${esc(eco.title)}</h1>
  <p class="lede">${esc(eco.tagline)}</p>
  <div class="badges"><span class="badge">${esc(eco.os)}</span><span class="badge">${esc(
    eco.id,
  )}</span><span class="badge">官方维护</span></div>
</div></div>

<div class="wrap">

<section>
  <h2>安装</h2>
  ${
    eco.alt && eco.alt.length
      ? `<div class="tabs" role="tablist">${altTabs}</div>`
      : ''
  }
  <div class="code" id="main-code"><pre><code>${esc(
    eco.install.join('\n'),
  )}</code></div>
  ${altBlocks}
</section>

${
  pkgCards
    ? `<section>
  <h2>现在能装什么</h2>
  <div class="pkgs">
${pkgCards}
  </div>
  <p class="note" style="margin-top:.9rem">版本直接来自仓库索引 —— 这个页面和索引永远一致。</p>
</section>`
    : ''
}

<section>
  <h2>其它生态</h2>
  <div class="eco">
${others}
  </div>
</section>

${
  faq
    ? `<section>
  <h2>常见问题</h2>
${faq}
</section>`
    : ''
}

</div>

<footer><div class="wrap links">
  ${eco.docs ? `<a href="${esc(eco.docs)}">安装文档</a>` : ''}
  ${eco.source ? `<a href="${esc(eco.source)}">仓库</a>` : ''}
  ${eco.key ? `<a href="${esc(eco.key)}">公钥</a>` : ''}
  <a href="https://www.x-cmd.com/">x-cmd.com</a>
</div></footer>


<!-- 结构化数据：软件本身 + FAQ（FAQPage 才能进搜索结果的富摘要） -->
<script type="application/ld+json">${esc(JSON.stringify(jsonLd))}</script>
<script>
(function(){
  document.querySelectorAll('.code').forEach(function(box){
    var pre = box.querySelector('pre');
    var btn = document.createElement('button');
    btn.className = 'copy'; btn.textContent = '复制';
    btn.addEventListener('click', function(){
      var text = pre.innerText.replace(/^\\$ /gm, '');
      var done = function(){ btn.textContent = '已复制'; setTimeout(function(){ btn.textContent='复制'; }, 1400); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function(){ fallback(text, done); });
      } else { fallback(text, done); }
    });
    box.appendChild(btn);
  });
  function fallback(text, done){
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch(e) {}
    document.body.removeChild(ta);
  }
  var tabs = document.querySelectorAll('.tab');
  tabs.forEach(function(t){
    t.addEventListener('click', function(){
      tabs.forEach(function(x){ x.setAttribute('aria-selected','false'); });
      t.setAttribute('aria-selected','true');
      document.querySelectorAll('[data-alt]').forEach(function(d){ d.hidden = true; });
      var i = t.getAttribute('data-i');
      var main = document.getElementById('main-code');
      if (i === '0') { main.hidden = false; }
      else { main.hidden = true; var alt = document.querySelector('[data-alt="'+i+'"]'); if (alt) alt.hidden = false; }
    });
  });
})();
</script>
</body>
</html>
`;
}

/** 404 页：没有这个生态的仓时，给一个像样的页面（而不是站点的 404） */
export function renderNotFound(ecoId: string): string {
  const others = ECOS.map((e) => `<a href="/${e.id}/"><b>${esc(e.id)}</b><span>${esc(e.os)}</span></a>`).join('\n');
  // 结构化数据：SoftwareApplication + FAQPage
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: eco.id,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: eco.os,
        description: eco.tagline,
        url: `https://www.x-cmd.com/${eco.id}/`,
        softwareVersion: [...pkgs.entries()][0]?.[1] ? [...[...pkgs.values()][0]][0] : '',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        install: eco.install.join('\n'),
        author: { '@type': 'Organization', name: 'x-cmd', url: 'https://www.x-cmd.com/' },
      },
      ...(eco.faq && eco.faq.length
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: eco.faq.map(([q, a]) => ({
                '@type': 'Question',
                name: q,
                acceptedAnswer: { '@type': 'Answer', text: a },
              })),
            },
          ]
        : []),
    ],
  };

  return `<!doctype html>
<html lang="zh-Hans"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>没有这一页 · x-cmd</title><style>${CSS}</style></head>
<body>
<div class="hero"><div class="wrap">
  <div class="eyebrow">404</div>
  <h1>这里没有东西</h1>
  <p class="lede">${esc(ecoId)} 这个生态没有这个路径。下面是有的：</p>
</div></div>
<div class="wrap"><section><h2>八个生态</h2><div class="eco">
${others}
</div></section></div>
</body></html>
`;
}
