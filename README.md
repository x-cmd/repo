# x-repo —— 生态仓的 Cloudflare Worker

> 把 release 里的包映射到客户端协议要求的路径。

## 为什么需要它

deb / rpm / pacman 的协议把包的位置写死成"与索引同目录"：

| 生态 | 协议字段 | 取包方式 |
|---|---|---|
| deb | `Packages` 的 `Filename` | 相对仓库根（apt 实测会拼成 `base/http://...`，不支持绝对 URL） |
| rpm | `primary.xml` 的 `location href` | 相对仓库根 |
| pacman | db 的 `%FILENAME%` | 相对 db 所在目录 |

而我们的约束是**下载包不进 git 仓**（`pool/`、`Packages/` 里不放二进制）。
两者只能靠一层映射调和。

只有 apk 例外：v3 索引（`apk mkndx`）的 `pkgname-spec` 可以是绝对 URL，
包能直接指向 release —— 但代价是索引要 apk-tools 3.x（Alpine 3.23+）。

## 怎么工作

```
客户端要 https://www.x-cmd.com/deb/pool/main/x/x-cmd/x-cmd_0.9.9_all.deb
实际在 https://github.com/x-cmd/deb/releases/download/.../x-cmd_0.9.9_all.deb
```

worker 收到请求 → 查映射表 → 302 到 release 资产。
没命中映射的路径（索引、文档、页面）→ 透传给该生态的 GitHub Pages。

映射表来自各生态仓根下的 `packages.json`（由 CI 生成、提交进仓）：

```json
{
  "deb": {
    "pool/main/x/x-cmd/x-cmd_0.9.9_all.deb":
      "https://github.com/x-cmd/deb/releases/download/x-cmd-0.9.9/x-cmd_0.9.9_all.deb"
  }
}
```

## 覆盖的路径

`/deb`、`/rpm`、`/apk`、`/pacman` 四个前缀（`www.x-cmd.com` 与 `x-cmd.com`）。

## 开发

```sh
npm test           # 核心逻辑的离线测试
npm run dev        # 本地起 worker
npm run deploy     # 部署
```

核心逻辑（路径切分、映射命中）有离线测试：`src/index.test.ts`。
