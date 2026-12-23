<div align="center">
  <h1>Kata Cloud Monitor</h1>
  <p><strong>按量计费云服务器公网出站监控看板，内置 nftables 按服务计费账本与 EasyTier 组网节点遥测</strong></p>
  <p><a href="README.md">🌎 English</a>&nbsp;&nbsp;·&nbsp;&nbsp;<strong>🇨🇳 中文</strong></p>
  <p>
    <a href="https://github.com/wty-yy/kata-portal"><img src="https://img.shields.io/badge/Kata_AI_Tool_Stack-kata--portal-2563EB?style=flat-square&logo=stackblitz&logoColor=white" alt="Kata AI Tool Stack"></a>
    <img src="https://img.shields.io/badge/OS-Linux-334155?style=flat-square&logo=linux&logoColor=white" alt="支持系统：Linux">
    <img src="https://img.shields.io/badge/Python-3-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3">
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-16A34A?style=flat-square" alt="MIT 许可证"></a>
  </p>
</div>

该仓库属于 **Kata AI Tool Stack**，提供零第三方依赖的 Python 3 HTTP 服务、内核 `nftables` 按服务流量账本、终端摘要 CLI 与中英双语响应式网页看板，用于按使用流量监控云服务器公网出站、剔除免费内网/VPC 流量、按服务归因费用并展示 EasyTier 组网节点状态。

## 界面预览

<table>
  <tr>
    <th width="76%">桌面端</th>
    <th width="24%">移动端</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/desktop-zh.png" alt="桌面端看板预览（中文）" height="420"></td>
    <td align="center"><img src="docs/assets/mobile-zh.png" alt="移动端看板预览（中文）" height="420"></td>
  </tr>
</table>

## 核心特性

- **精准公网计费出站记账**：通过独立只读 `nftables` 记账表将私有 VPC 与 RFC 6598（`100.64.0.0/10`）免费内网流量分离至 `vpc-internal`，每 20 秒持久化汇总 `rustdesk-hbbr`、`rustdesk-hbbs`、`easytier`、`xray-intranet`、`ssh` 与 `other` 的单调增量，重启不丢失。
- **实时带宽与多尺度趋势图**：每 2 秒采样 `/proc/net/dev` 绘制最近 3 分钟实时出/入站带宽曲线，并融合 `vnstat --json` 与服务账本提供 `5 分钟`、`24 小时`、`30 天` 与 `按月` 的按服务堆叠或出/入站对比视图，悬停显示小时级 Xray 目标端口与 RustDesk 中继活动。
- **交互式 2D/3D 每日流量热力图**：支持 2D 网格与可拖拽旋转缩放的 3D 等距柱状图展示近 12 个月每日公网计费出站，内置 7 套配色、年份切换与点击单日联动下方服务明细。
- **费用估算与预算进度**：内置可调出站单价（`¥/GB`）、月预算进度条、带宽峰值占比以及主机运行时间、内存与系统负载监控。
- **中英双语单键切换界面与终端 CLI**：内置中/英文完整本地化（`?lang=zh-CN|en`、`localStorage` 与浏览器语言自动识别）、单按钮 `EN`/`中文` 语言切换、单图标日/月暗亮主题切换、桌面/移动端自适应布局及零依赖终端摘要工具（`src/cli.py`）。

## 快速开始

运行环境需要 Linux 与 Python `>= 3.10`；历史流量曲线、按服务精确记账与组网节点展示可选依赖主机上的 `vnstat`、`nftables`、`systemd` 和 `easytier-cli`。

```bash
# 克隆仓库
git clone https://github.com/wty-yy/kata-cloud-monitor.git
cd kata-cloud-monitor

# 复制示例环境变量文件并按需修改监听地址、网卡与单价
cp .env.example .env

# 在本机 127.0.0.1:1111 启动服务
DASH_BIND=127.0.0.1 DASH_PORT=1111 python3 src/server.py

# 通过 CLI 查询运行中实例的公网流量与费用摘要
python3 src/cli.py --url http://127.0.0.1:1111
```

### Systemd 与 nftables 部署

`config/nftables/` 与 `deploy/systemd/` 提供只读记账表、20 秒持久化定时器与加固版网页服务模板：

```bash
# 安装只读按服务 nftables 记账表与 systemd 单元
sudo install -m 0644 config/nftables/cloud-traffic-acct.nft /etc/nftables.d/cloud-traffic-acct.nft
sudo install -m 0644 deploy/systemd/cloud-traffic-*.service deploy/systemd/cloud-traffic-ledger.timer /etc/systemd/system/

# 在仓库外放置主机专属配置与可选 Xray 主机别名映射
sudo install -d -m 0755 /etc/kata-cloud-monitor /var/lib/kata-cloud-monitor
sudo cp .env.example /etc/kata-cloud-monitor/monitor.env
sudo cp config/host_aliases.example.json /etc/kata-cloud-monitor/host_aliases.json

# 启用记账规则、定时落盘器与网页看板服务
sudo systemctl daemon-reload
sudo systemctl enable --now cloud-traffic-acct.service cloud-traffic-ledger.timer cloud-traffic-dash.service
```

## 配置

服务端、账本采集器与 CLI 均通过环境变量配置（参见 [.env.example](.env.example)），运行期账本、`.env` 与主机别名表均不提交到仓库。

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DASH_BIND` | `127.0.0.1` | HTTP 监听地址（生产环境建议设为内网组网 IP，支持 `IP_FREEBIND`） |
| `DASH_PORT` | `1111` | HTTP 监听端口 |
| `DASH_TITLE` | `Kata Cloud Monitor` | 网页顶栏标题 |
| `DASH_AVATAR` | `CM` | 顶栏左侧双字符标识 |
| `DASH_IFACE` | `eth0` | `/proc/net/dev` 与 `vnstat` 监控的公网主网卡名 |
| `DASH_ET_IFACE` | `easytier0` | 统计累计隧道流量的组网网卡名 |
| `DASH_PUBLIC_IP` | *（空）* | 可选：顶栏副标题展示的公网 IP 标签 |
| `DASH_PRICE_PER_GB` | `0.80` | 默认公网出站单价（人民币/GB，按 `1024 MB` 计） |
| `DASH_BANDWIDTH_MBPS` | `30` | 带宽峰值上限（Mbps），用于计算带宽进度条占比 |
| `DASH_BUDGET_CNY` | `20.0` | 默认月度流量预算（人民币） |
| `DASH_LEDGER_PATH` | `/var/lib/kata-cloud-monitor/service_ledger.json` | 按服务持久化 JSON 账本文件路径 |
| `DASH_NFT_TABLE` | `cloud_traffic_acct` | 内核 `inet` 协议族 nftables 记账表名称 |
| `LEDGER_HOST_ALIASES_PATH` | *（空）* | 可选：用于 Xray 端口提示的 IP 到主机名 JSON 映射文件路径 |
| `DASH_DEMO_DATA` | *（空）* | 可选：离线演示或界面测试用的 JSON 快照数据文件路径 |
| `DASH_URL` | `http://127.0.0.1:1111` | `src/cli.py` 默认查询的服务端地址 |

## 目录与主要接口

- `src/server.py`：零依赖 `ThreadingHTTPServer`（`IP_FREEBIND`）、`/proc` / `vnstat` / `easytier-cli` 采集器与静态资源服务。
- `src/ledger.py`：`nftables` 计数器单调增量汇总脚本，支持 `easytier.service` cgroupv2 变更重载与小时级 Xray/RustDesk 活动提取。
- `src/cli.py`：终端公网流量与分服务费用摘要查询脚本。
- `public/`：无构建静态前端（`index.html`、`css/app.css`、`js/i18n.js`、`js/app.js`）。
- `config/` 与 `deploy/`：脱敏后的 `nftables` 记账规则、主机别名示例与 `systemd` 服务/定时器模板。

HTTP 接口：`GET /`（网页看板）、`GET /api/stats`（完整遥测 JSON 快照）与 `GET /healthz`（`200 ok`）。

---

属于 **Kata AI Tool Stack** — 完整工具栈与统一主面板见 [kata-portal](https://github.com/wty-yy/kata-portal)。
