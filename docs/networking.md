# 网络与部署边界

> 结论：**官方只支持局域网或用户自建的私有网络**。Lite 不内置公网穿透、隧道、中继或第二套认证；推荐用 WireGuard（或 Tailscale 等 overlay）把手机接进私有网络。公网直接暴露、Cloudflare Tunnel 和第三方远程网关都不在官方支持范围内。

这是**支持边界，不是技术上的强制隔离**：Lite 无法检测或阻止部署者把 DSH 暴露到公网；它只是不提供、不验收、不承诺这条路径。选择公网入口时，安全责任在部署者。

## 为什么把边界放在网络层

Lite 不是只读看板。它能发 prompt、批准工具、切换权限预设、选择 Workspace、导出会话；这些操作最终都以宿主用户的权限执行。把它直接放到公网，等于把一套高权限的 DSH 控制面放到公网。

同时：

- Lite 不新增认证，完全继承 DSH 的 Host / Origin 栅栏和浏览器 cookie；
- DSH 的浏览器会话是**单一共享身份**，没有设备级撤销、角色或审计；
- 公网入口一旦泄露 cookie，攻击者获得的是整套 DSH 能力，而不只是“看会话”；
- PWA 需要稳定 origin；临时隧道每次换域名会丢 cookie、Service Worker、localStorage 和已安装的 PWA。

把入口留在私有网络内，VPN 负责网络层身份，DSH 继续只监听局域网/回环，是当前代价最小、边界最清楚的方案。

## 支持范围

| 入口 | 状态 | 说明 |
|:--|:--:|:--|
| 同一局域网 | ✅ 官方支持 | 手机与 DSH 在同一网段；建议 HTTPS |
| WireGuard | ✅ 推荐 | 动态 IPv6 + DDNS + WireGuard 是推荐路径；手机在外网先连 WG |
| Tailscale 等私有 overlay | ✅ 可用 | 与 WireGuard 同类；按自己的信任模型部署 |
| 公网端口转发 / 直接暴露 3080 | ❌ 不支持 | 风险由部署者承担；至少加 mTLS / Access，仍不推荐 |
| Cloudflare Quick Tunnel | ❌ 不支持 | URL 每次启动都变，PWA 无法稳定使用 |
| Cloudflare Named Tunnel + Access | ⚠️ 实验性 | 仅高级用户自建；见下文，不在官方验收范围 |
| 第三方中继 / 托管远程网关 | ❌ 不支持 | 不要把 DSH 控制权交给第三方服务 |

## 推荐：动态 IPv6 + DDNS + WireGuard

目标是让手机在 4G/5G 下像在局域网里一样访问，同时 **3080 不对公网开放**。下面是最小示意，按自己的路由器/主机拓扑调整。

### 1. 只让 DSH 监听内网

DSH 继续绑定局域网地址或 `127.0.0.1`，TLS 由现有的 dsh 监听或本机反代终结。确认监听面：

```bash
lsof -nP -iTCP:3080 -sTCP:LISTEN
```

应只看到 `127.0.0.1:3080` 或具体的局域网地址，不应是 `*:3080` / `[::]:3080`。

### 2. WireGuard 只开一个 UDP 端口

主机侧示意：

```ini
[Interface]
Address = 10.66.66.1/24
ListenPort = 51820
PrivateKey = <host-private-key>

[Peer]
PublicKey = <phone-public-key>
AllowedIPs = 10.66.66.2/32
```

手机侧示意：

```ini
[Interface]
Address = 10.66.66.2/32
PrivateKey = <phone-private-key>
DNS = 10.66.66.1

[Peer]
PublicKey = <host-public-key>
Endpoint = dsh.example.com:51820
AllowedIPs = 10.66.66.0/24, 192.168.1.0/24
PersistentKeepalive = 25
```

说明：

- `Endpoint` 用 DDNS 域名，AAAA 记录指向家里的动态 IPv6；DDNS 客户端更新 AAAA 后，WireGuard 重新解析即可。
- `AllowedIPs` 按拓扑调整：DSH 在 WG 网段就只写 `10.66.66.0/24`；WG 在路由器上、DSH 在 LAN 后面，再加 `192.168.1.0/24`。
- 不要随手写 `0.0.0.0/0`；那是全流量隧道，DNS 和路由行为都会变。
- 防火墙只放行 UDP 51820（以及你实际使用的 WG 端口），**不要放行 TCP 3080**。IPv6 防火墙尤其要检查，很多系统默认允许入站。
- 如果家里没有公网 IPv6、或处于 CGNAT，WireGuard 直连不成立；此时用一台有公网地址的小主机做 WG 中继，或把 Cloudflare 方案当作实验性替代。

### 3. 访问与验收

手机开 WireGuard 后访问：

```text
https://dsh.example.com:3080/lite/
```

或者直接访问 WG 地址（按你的 TLS 证书配置）：

```text
https://10.66.66.1:3080/lite/
```

验收清单：

- 关 Wi-Fi、只开 5G + WireGuard：`/lite/` 能打开，审批/提问/图片/导出正常；
- 关 WireGuard：同一个公网地址不可达；
- 从公网直接 `curl` 3080：超时或拒绝，不应返回 DSH 页面；
- `lsof` / 防火墙确认 3080 没有出现在 WAN 侧；
- PWA 安装后重启浏览器，cookie 和已安装壳仍在；
- 日志里没有来自公网的 3080 请求。

## 实验性：Cloudflare Named Tunnel + Access

> 这不是官方支持路径，也不承诺安全验收。只建议能自己审阅 cloudflared、Cloudflare Access 和 DSH Host/Origin 配置的人使用。

如果确实无法用 WireGuard，**Named Tunnel** 是比 Quick Tunnel 更现实的公网入口：稳定域名、出站连接、无入站端口。要点：

1. 用 Named Tunnel，不用 Quick Tunnel；Quick Tunnel 的临时域名会破坏 PWA 的 origin、cookie 和缓存。
2. DSH 用原生 TLS 监听；在启动参数中加入：
   ```text
   --public-url https://dsh.example.com
   --trusted-host dsh.example.com
   ```
   `--public-url` 只影响公告 URL；真正决定接受哪个 Host 的是 `--trusted-host`。
3. 隧道/反代必须保留或设置 **Host 和 Origin 都是公网域名**。否则 DSH 的 cookie 会绑定到 `127.0.0.1:3080`，浏览器不会带回来。
4. 在 Cloudflare 侧加 **Access** 或等价的身份认证；只靠“URL 很随机”不是权限。DSH 本身没有设备级撤销，Access 是必要的补充。
5. 公开的是**完整 DSH**，不是只暴露 Lite。Lite-only 网关需要额外解决 DSH API 凭证和 Peer 归属，当前不做。
6. 不要把 `--trusted-host` 写成通配；不要在没有 Access/mTLS 的情况下把 3080 直接暴露到公网。

示意配置（按 cloudflared 当前版本文档核对字段；`noTLSVerify` 只在源站证书与域名不匹配时使用）：

```yaml
tunnel: dsh
credentials-file: /path/to/dsh.json

ingress:
  - hostname: dsh.example.com
    service: https://127.0.0.1:3080
    originRequest:
      httpHostHeader: dsh.example.com
      noTLSVerify: true
  - service: http_status:404
```

这套配置没有进入 CI 或真实宿主验收；把它当作“自带反代”的高级用法，而不是 Lite 的功能承诺。

## 变更记录

- 2026-11-25：确定 LAN-first 边界；官方支持局域网和用户自建的私有网络（WireGuard 推荐），不内置公网穿透；Cloudflare Named Tunnel + Access 仅作为实验性自建方案记录。