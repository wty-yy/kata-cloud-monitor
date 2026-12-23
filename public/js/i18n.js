// Zero-dependency bilingual i18n module (zh-CN / en) for Kata Cloud Monitor.
// Resolution priority: URL ?lang= > localStorage > navigator.language (zh* -> zh-CN, else en).

export const SUPPORTED_LOCALES = ['zh-CN', 'en'];
export const LANG_STORAGE_KEY = 'kata_cloud_monitor_lang';

export function normalizeLocale(raw) {
  if (raw === null || raw === undefined) return null;
  const val = String(raw).trim().toLowerCase().replace(/_/g, '-');
  if (!val) return null;
  if (val === 'zh' || val.startsWith('zh-')) return 'zh-CN';
  if (val === 'en' || val.startsWith('en-')) return 'en';
  return null;
}

export function resolveLocale({ search = '', stored = null, navigatorLang = '' } = {}) {
  if (typeof search === 'string' && search.trim()) {
    try {
      const qs = search.startsWith('?') ? search.slice(1) : search;
      const params = new URLSearchParams(qs);
      const fromUrl = normalizeLocale(params.get('lang'));
      if (fromUrl) return fromUrl;
    } catch {
      /* ignore malformed query strings */
    }
  }

  const fromStorage = normalizeLocale(stored);
  if (fromStorage) return fromStorage;

  const nav = String(navigatorLang || '').trim().toLowerCase().replace(/_/g, '-');
  if (nav === 'zh' || nav.startsWith('zh-')) return 'zh-CN';
  return 'en';
}

export const WEEKDAYS = {
  'zh-CN': ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

export const MONTHS = {
  'zh-CN': ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export const MESSAGES = {
  'zh-CN': {
    // Document & Header
    'app.title': '{title} · 云端流量与费用监控',
    'header.defaultTitle': '云端流量监控',
    'header.defaultBadge': '仅内网可见',
    'header.statusLive': '实时连接',
    'header.statusPaused': '已暂停',
    'header.statusError': '连接异常',
    'header.metaPublic': '公网 {ip}',
    'header.metaIntranet': '内网 {host}:{port}',
    'header.metaIface': '{iface} ({mbps} Mbps)',
    'header.priceLabel': '出站单价 ¥',
    'header.priceUnit': '/GB',
    'header.budgetLabel': '月预算 ¥',
    'header.pause': '暂停',
    'header.resume': '恢复',
    'header.refresh': '刷新',
    'header.langTitle': '切换为英文 (English)',
    'header.themeToLight': '切换浅色主题',
    'header.themeToDark': '切换深色主题',

    // Top KPI Strip
    'kpi.todayTitle': '今日公网流出',
    'kpi.todayTag': '精准计费',
    'kpi.todayCostEst': '预估 {cost}',
    'kpi.todaySub': '公网入站 {rx} · {iface} 原始出站 {rawTx}',
    'kpi.todaySubLoading': '今日入站（免费）：--',

    'kpi.monthTitle': '本月公网流出',
    'kpi.monthTag': '月度账本',
    'kpi.monthCostEst': '预估 {cost} / 预算 ¥{budget}',
    'kpi.budgetSub': '预算占比 {pct}% · 公网入站 {rx}',
    'kpi.budgetSubLoading': '月预算占比：--',

    'kpi.liveTitle': '实时网卡速度 ({iface})',
    'kpi.liveTag': '峰值 {mbps} Mbps',
    'kpi.liveSub': '↓ 入站 {rx} · 占峰值 {pct}%',
    'kpi.liveSubLoading': '入站：-- · 峰值占比 --%',

    'kpi.bootTitle': '本次开机累计',
    'kpi.uptimeTag': '运行 {uptime}',
    'kpi.uptimeLoading': '运行 --',
    'kpi.bootSub': '开机 {iface} 入站：↓ {rx}',
    'kpi.bootSubLoading': '开机入站：--',
    'kpi.sysSub': '内存 {mem} · 负载 {load}',
    'kpi.sysSubLoading': '内存 -- · 负载 --',

    // Time & Duration
    'time.daysHours': '{d}天 {h}时',
    'time.hoursMins': '{h}时 {m}分',
    'time.mins': '{m}分钟',
    'dur.sec': '{s} 秒',
    'dur.min': '{m} 分钟',
    'dur.hours': '{h} 小时',
    'dur.hoursMins': '{h} 小时 {m} 分',

    // Heatmap Panel
    'heat.title': '每日流量',
    'heat.yearAria': '每日流量时间范围',
    'heat.pastYear': '近一年',
    'heat.yearOption': '{year} 年',
    'heat.subtitle': '近 12 个月每日公网计费出站，点击查看明细',
    'heat.dimAria': '热力图维度',
    'heat.activeDays': '{n} 天有流量',
    'heat.activeDaysOne': '1 天有流量',
    'heat.weekMon': '周一',
    'heat.weekWed': '周三',
    'heat.weekFri': '周五',
    'heat.gridAria': '每日公网流出热力图',
    'heat.svg3dAria': '3D 每日流量柱状图',
    'heat.hint3d': '拖拽旋转 · 滚轮缩放 · 双击复位',
    'heat.zoomOut': '缩小',
    'heat.zoomIn': '放大',
    'heat.resetView': '复位视角',
    'heat.loading': '正在加载每日账本...',
    'heat.colorLabel': '配色',
    'heat.colorAria': '热力图配色',
    'heat.low': '低',
    'heat.high': '高',
    'heat.cellAria': '{date}: 公网计费出站 {tx} ({cost})',
    'heat.dayNoRecord': '当日无公网出站记录',
    'heat.daySummary': '出站',
    'heat.dayInbound': '入站',
    'heat.tagToday': '今日',
    'heat.tagLedger': '已联动下方明细',
    'heat.tagVnstat': 'vnStat 历史',
    'heat.tagClickHint': '点击任意方块切换查看',
    'heat.tipBillableTx': '↑ 计费出站',
    'heat.tipEstCost': '预估费用',
    'heat.tipPublicRx': '↓ 公网入站',

    // Color Palette Names
    'palette.Blue': '蓝色',
    'palette.Green': '绿色',
    'palette.Teal': '青色',
    'palette.Purple': '紫色',
    'palette.Pink': '粉色',
    'palette.Orange': '橙色',
    'palette.Monochrome': '黑白',

    // Chart Panel
    'chart.rangeAria': '图表时间范围',
    'chart.viewAria': '柱状图视图',
    'chart.tabLive': '实时',
    'chart.tab5m': '5 分钟',
    'chart.tab24h': '24 小时',
    'chart.tab30d': '30 天',
    'chart.tabMonth': '按月',
    'chart.viewService': '按服务',
    'chart.viewTxRx': '出/入站',
    'chart.legendTx': '{iface} 出站',
    'chart.legendRx': '{iface} 入站',
    'chart.legendPreLedger': '升级前合计',
    'chart.titleLive': '实时 {iface} 带宽（每 2 秒采样 · 最近 3 分钟）',
    'chart.title5mSvc': '每 5 分钟服务出站拆分（最近 3 小时）',
    'chart.title5mTxRx': '每 5 分钟 {iface} 流量（最近 3 小时）',
    'chart.titleHourSvc': '每小时服务出站与端口明细（最近 24 小时）',
    'chart.titleHourTxRx': '每小时 {iface} 流量（最近 24 小时）',
    'chart.titleDaySvc': '每日各服务计费出站（最近 30 天）',
    'chart.titleDayTxRx': '每日 {iface} 流量（最近 30 天）',
    'chart.titleMonthSvc': '每月各服务计费出站（最近 12 个月）',
    'chart.titleMonthTxRx': '每月 {iface} 流量（最近 12 个月）',
    'chart.empty': 'vnStat 正在采集首批数据（约 1 分钟后显示）...',
    'chart.tipTx': '↑ 出站',
    'chart.tipRx': '↓ 入站',
    'chart.tipIfaceTx': '↑ {iface} 出站',
    'chart.tipIfaceRx': '↓ {iface} 入站',
    'chart.tipEstCap': '估算上限',
    'chart.tipXrayPorts': 'Xray 端口：',
    'chart.tipHbbr': 'RustDesk 中继：',
    'chart.tipHbbrValue': '{count} 次 · 约 {dur}',

    // Per-Service Breakdown Panel
    'svc.title': '各服务公网流量与费用',
    'svc.backToToday': '回到今日',
    'svc.rangeAria': '服务统计范围',
    'svc.tabToday': '今日',
    'svc.tabMonth': '本月',
    'svc.tabTotal': '累计',
    'svc.loading': '正在加载内核 nftables 记账数据...',
    'svc.loadingShort': '加载中...',
    'svc.initializing': '账本初始化中（约 20 秒内生成）...',
    'svc.noData': '暂无数据',
    'svc.rangeToday': '今日 ({date})',
    'svc.rangeMonth': '本月 ({month})',
    'svc.rangeTotal': '账本累计',
    'svc.summaryBillable': '{range} 公网计费出站：',
    'svc.summaryVpcExcluded': '已剔除免费内网/VPC：',
    'svc.stateActive': '运行中',
    'svc.stateSystem': '系统',
    'svc.inboundFree': '↓ 入站 {rx}（免费）',
    'svc.footnote': '基于内核 <code>nftables ({table})</code> 仅统计 <code>{iface}</code> 公网 IP 流量（已自动剔除 <code>lo</code> / <code>{etIface}</code> 及私有 VPC / <code>100.64.0.0/10</code> 免费内网流量），每 20 秒持久化落盘，重启不丢失。',

    // Built-in Service Catalog
    'svc.item.rustdesk-hbbr.label': 'RustDesk 中继 (hbbr)',
    'svc.item.rustdesk-hbbr.short': 'RustDesk 中继',
    'svc.item.rustdesk-hbbr.desc': '远程桌面走中转时的主要流量来源',
    'svc.item.rustdesk-hbbs.label': 'RustDesk 信令 (hbbs)',
    'svc.item.rustdesk-hbbs.short': 'RustDesk 信令',
    'svc.item.rustdesk-hbbs.desc': 'ID 注册与打洞握手（极小流量）',
    'svc.item.easytier.label': 'EasyTier 内网中枢',
    'svc.item.easytier.short': 'EasyTier',
    'svc.item.easytier.desc': '内网节点心跳、打洞与本看板访问',
    'svc.item.xray-intranet.label': 'Xray 内网网关',
    'svc.item.xray-intranet.short': 'Xray 网关',
    'svc.item.xray-intranet.desc': '移动端访问内网白名单端口',
    'svc.item.ssh.label': 'SSH 远程管理',
    'svc.item.ssh.short': 'SSH',
    'svc.item.ssh.desc': 'SSH 终端连接与文件同步',
    'svc.item.other.label': '其他公网流量',
    'svc.item.other.short': '其他公网',
    'svc.item.other.desc': '其余公网请求 / 未归类流量',

    // Peers Table Panel
    'peers.title': 'EasyTier 节点状态',
    'peers.colNode': '节点',
    'peers.colIp': 'IP',
    'peers.colRoute': '链路',
    'peers.colLatency': '延迟',
    'peers.colTraffic': '收 / 发',
    'peers.empty': '暂无节点数据',
    'peers.routeLocal': '本机',
    'peers.routeP2p': 'P2P',
    'peers.routeRelay': '中继',

    // Footer
    'footer.note': '说明：云服务器按使用流量通常仅计公网出方向（1 GB = 1024 MB）；各服务账本已剥离免费内网流量，最终计费以云厂商账单为准。',
    'footer.updatedAt': '更新于 {time}',
  },

  en: {
    // Document & Header
    'app.title': '{title} · Cloud Traffic & Cost Monitor',
    'header.defaultTitle': 'Kata Cloud Monitor',
    'header.defaultBadge': 'Intranet Only',
    'header.statusLive': 'Live',
    'header.statusPaused': 'Paused',
    'header.statusError': 'Disconnected',
    'header.metaPublic': 'Public {ip}',
    'header.metaIntranet': 'Bind {host}:{port}',
    'header.metaIface': '{iface} ({mbps} Mbps)',
    'header.priceLabel': 'Rate ¥',
    'header.priceUnit': '/GB',
    'header.budgetLabel': 'Budget ¥',
    'header.pause': 'Pause',
    'header.resume': 'Resume',
    'header.refresh': 'Refresh',
    'header.langTitle': 'Switch language',
    'header.themeToLight': 'Switch to light theme',
    'header.themeToDark': 'Switch to dark theme',

    // Top KPI Strip
    'kpi.todayTitle': 'Today Public Egress',
    'kpi.todayTag': 'Exact Billing',
    'kpi.todayCostEst': 'Est. {cost}',
    'kpi.todaySub': 'Public RX {rx} · Raw {iface} TX {rawTx}',
    'kpi.todaySubLoading': 'Today RX (free): --',

    'kpi.monthTitle': 'Monthly Public Egress',
    'kpi.monthTag': 'Monthly Ledger',
    'kpi.monthCostEst': 'Est. {cost} / Budget ¥{budget}',
    'kpi.budgetSub': 'Budget {pct}% · Public RX {rx}',
    'kpi.budgetSubLoading': 'Monthly budget: --',

    'kpi.liveTitle': 'Live NIC Rate ({iface})',
    'kpi.liveTag': 'Cap {mbps} Mbps',
    'kpi.liveSub': '↓ RX {rx} · {pct}% of cap',
    'kpi.liveSubLoading': 'RX: -- · --% of cap',

    'kpi.bootTitle': 'Since Boot Total',
    'kpi.uptimeTag': 'Up {uptime}',
    'kpi.uptimeLoading': 'Up --',
    'kpi.bootSub': 'Boot {iface} RX: ↓ {rx}',
    'kpi.bootSubLoading': 'Boot RX: --',
    'kpi.sysSub': 'Mem {mem} · Load {load}',
    'kpi.sysSubLoading': 'Mem -- · Load --',

    // Time & Duration
    'time.daysHours': '{d}d {h}h',
    'time.hoursMins': '{h}h {m}m',
    'time.mins': '{m}m',
    'dur.sec': '{s}s',
    'dur.min': '{m}m',
    'dur.hours': '{h}h',
    'dur.hoursMins': '{h}h {m}m',

    // Heatmap Panel
    'heat.title': 'Daily Traffic',
    'heat.yearAria': 'Daily traffic date range',
    'heat.pastYear': 'Past Year',
    'heat.yearOption': '{year}',
    'heat.subtitle': '12-month billable public egress; click a day to inspect',
    'heat.dimAria': 'Heatmap view mode',
    'heat.activeDays': '{n} active days',
    'heat.activeDaysOne': '1 active day',
    'heat.weekMon': 'Mon',
    'heat.weekWed': 'Wed',
    'heat.weekFri': 'Fri',
    'heat.gridAria': 'Daily public egress heatmap',
    'heat.svg3dAria': '3D daily traffic bar chart',
    'heat.hint3d': 'Drag to rotate · Scroll to zoom · Double-click to reset',
    'heat.zoomOut': 'Zoom out',
    'heat.zoomIn': 'Zoom in',
    'heat.resetView': 'Reset view',
    'heat.loading': 'Loading daily ledger...',
    'heat.colorLabel': 'Color',
    'heat.colorAria': 'Heatmap color palette',
    'heat.low': 'Low',
    'heat.high': 'High',
    'heat.cellAria': '{date}: Billable public TX {tx} ({cost})',
    'heat.dayNoRecord': 'No public egress recorded',
    'heat.daySummary': 'TX',
    'heat.dayInbound': 'RX',
    'heat.tagToday': 'Today',
    'heat.tagLedger': 'Synced to breakdown',
    'heat.tagVnstat': 'vnStat history',
    'heat.tagClickHint': 'Click any day to inspect',
    'heat.tipBillableTx': '↑ Billable TX',
    'heat.tipEstCost': 'Est. Cost',
    'heat.tipPublicRx': '↓ Public RX',

    // Color Palette Names
    'palette.Blue': 'Blue',
    'palette.Green': 'Green',
    'palette.Teal': 'Teal',
    'palette.Purple': 'Purple',
    'palette.Pink': 'Pink',
    'palette.Orange': 'Orange',
    'palette.Monochrome': 'Monochrome',

    // Chart Panel
    'chart.rangeAria': 'Chart time range',
    'chart.viewAria': 'Bar chart mode',
    'chart.tabLive': 'Live',
    'chart.tab5m': '5m',
    'chart.tab24h': '24h',
    'chart.tab30d': '30d',
    'chart.tabMonth': 'Month',
    'chart.viewService': 'By Service',
    'chart.viewTxRx': 'TX / RX',
    'chart.legendTx': '{iface} TX',
    'chart.legendRx': '{iface} RX',
    'chart.legendPreLedger': 'Pre-ledger total',
    'chart.titleLive': 'Live {iface} Bandwidth (2s samples · last 3 min)',
    'chart.title5mSvc': '5-Min Service Egress Split (last 3h)',
    'chart.title5mTxRx': '5-Min {iface} Traffic (last 3h)',
    'chart.titleHourSvc': 'Hourly Service Egress & Ports (last 24h)',
    'chart.titleHourTxRx': 'Hourly {iface} Traffic (last 24h)',
    'chart.titleDaySvc': 'Daily Billable Egress by Service (last 30d)',
    'chart.titleDayTxRx': 'Daily {iface} Traffic (last 30d)',
    'chart.titleMonthSvc': 'Monthly Billable Egress by Service (last 12m)',
    'chart.titleMonthTxRx': 'Monthly {iface} Traffic (last 12m)',
    'chart.empty': 'Collecting initial vnStat samples (~1 min)...',
    'chart.tipTx': '↑ TX',
    'chart.tipRx': '↓ RX',
    'chart.tipIfaceTx': '↑ {iface} TX',
    'chart.tipIfaceRx': '↓ {iface} RX',
    'chart.tipEstCap': 'Est. upper bound',
    'chart.tipXrayPorts': 'Xray ports: ',
    'chart.tipHbbr': 'RustDesk relay: ',
    'chart.tipHbbrValue': '{count} sessions · ~{dur}',

    // Per-Service Breakdown Panel
    'svc.title': 'Per-Service Public Traffic & Cost',
    'svc.backToToday': 'Back to today',
    'svc.rangeAria': 'Service summary range',
    'svc.tabToday': 'Today',
    'svc.tabMonth': 'Month',
    'svc.tabTotal': 'Total',
    'svc.loading': 'Loading kernel nftables accounting ledger...',
    'svc.loadingShort': 'Loading...',
    'svc.initializing': 'Initializing ledger (ready within ~20s)...',
    'svc.noData': 'No data',
    'svc.rangeToday': 'Today ({date})',
    'svc.rangeMonth': 'Month ({month})',
    'svc.rangeTotal': 'Ledger Total',
    'svc.summaryBillable': '{range} billable egress:',
    'svc.summaryVpcExcluded': 'Free VPC/internal excluded:',
    'svc.stateActive': 'Active',
    'svc.stateSystem': 'System',
    'svc.inboundFree': '↓ RX {rx} (free)',
    'svc.footnote': 'Kernel <code>nftables ({table})</code> accounts public IP traffic on <code>{iface}</code> only (excluding <code>lo</code>, <code>{etIface}</code>, and private VPC / <code>100.64.0.0/10</code> internal traffic), persisted every 20s across reboots.',

    // Built-in Service Catalog
    'svc.item.rustdesk-hbbr.label': 'RustDesk Relay (hbbr)',
    'svc.item.rustdesk-hbbr.short': 'RustDesk Relay',
    'svc.item.rustdesk-hbbr.desc': 'Primary egress from relayed remote desktop sessions',
    'svc.item.rustdesk-hbbs.label': 'RustDesk ID / Signaling (hbbs)',
    'svc.item.rustdesk-hbbs.short': 'RustDesk ID',
    'svc.item.rustdesk-hbbs.desc': 'ID registration and NAT traversal handshake',
    'svc.item.easytier.label': 'EasyTier Mesh Hub',
    'svc.item.easytier.short': 'EasyTier',
    'svc.item.easytier.desc': 'Mesh node heartbeats, relay, and dashboard traffic',
    'svc.item.xray-intranet.label': 'Xray Intranet Gateway',
    'svc.item.xray-intranet.short': 'Xray Gateway',
    'svc.item.xray-intranet.desc': 'Mobile client traffic routed to allowlisted LAN ports',
    'svc.item.ssh.label': 'SSH Management',
    'svc.item.ssh.short': 'SSH',
    'svc.item.ssh.desc': 'Remote shell sessions and file transfers',
    'svc.item.other.label': 'Other Public Egress',
    'svc.item.other.short': 'Other Public',
    'svc.item.other.desc': 'Remaining unclassified public internet traffic',

    // Peers Table Panel
    'peers.title': 'EasyTier Mesh Peers',
    'peers.colNode': 'Node',
    'peers.colIp': 'IP',
    'peers.colRoute': 'Route',
    'peers.colLatency': 'Latency',
    'peers.colTraffic': 'RX / TX',
    'peers.empty': 'No peer telemetry available',
    'peers.routeLocal': 'Local',
    'peers.routeP2p': 'P2P',
    'peers.routeRelay': 'Relay',

    // Footer
    'footer.note': 'Note: Pay-as-you-go cloud bandwidth typically bills public egress only (1 GB = 1024 MB). Service ledgers exclude free private/VPC traffic; final charges follow provider billing.',
    'footer.updatedAt': 'Updated {time}',
  },
};

let currentLang = 'en';

export function getLang() {
  return currentLang;
}

export function setLang(locale, { persist = false } = {}) {
  const norm = normalizeLocale(locale) || 'en';
  currentLang = norm;
  if (persist && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, norm);
    } catch {
      /* ignore storage failures */
    }
  }
  return currentLang;
}

export function initLang() {
  let stored = null;
  if (typeof localStorage !== 'undefined') {
    try {
      stored = localStorage.getItem(LANG_STORAGE_KEY);
    } catch {
      stored = null;
    }
  }
  const search = typeof window !== 'undefined' && window.location ? window.location.search : '';
  const navLang = typeof navigator !== 'undefined' ? (navigator.languages?.[0] || navigator.language || '') : '';
  return setLang(resolveLocale({ search, stored, navigatorLang: navLang }), { persist: false });
}

export function t(key, vars = null, locale = currentLang) {
  const lang = normalizeLocale(locale) || 'en';
  const dict = MESSAGES[lang] || MESSAGES.en;
  let text = Object.prototype.hasOwnProperty.call(dict, key)
    ? dict[key]
    : (Object.prototype.hasOwnProperty.call(MESSAGES.en, key) ? MESSAGES.en[key] : key);
  if (vars && typeof vars === 'object') {
    text = text.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, name) => (
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m
    ));
  }
  return text;
}

export function getWeekdayName(dayOfWeek, locale = currentLang) {
  const lang = normalizeLocale(locale) || 'en';
  return (WEEKDAYS[lang] || WEEKDAYS.en)[dayOfWeek] || '';
}

export function getMonthLabel(monthIndex1Based, locale = currentLang) {
  const lang = normalizeLocale(locale) || 'en';
  const arr = MONTHS[lang] || MONTHS.en;
  return arr[monthIndex1Based - 1] || '';
}

export function getServiceLabel(metaItem, locale = currentLang) {
  const id = metaItem?.id || '';
  const key = `svc.item.${id}.label`;
  const dict = MESSAGES[normalizeLocale(locale) || 'en'] || MESSAGES.en;
  if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
  return metaItem?.label || id;
}

export function getServiceShortName(metaItem, locale = currentLang) {
  const id = typeof metaItem === 'string' ? metaItem : (metaItem?.id || '');
  const key = `svc.item.${id}.short`;
  const dict = MESSAGES[normalizeLocale(locale) || 'en'] || MESSAGES.en;
  if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
  return (typeof metaItem === 'object' && metaItem?.label) ? metaItem.label : id;
}

export function getServiceDesc(metaItem, locale = currentLang) {
  const id = metaItem?.id || '';
  const key = `svc.item.${id}.desc`;
  const dict = MESSAGES[normalizeLocale(locale) || 'en'] || MESSAGES.en;
  if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
  return metaItem?.desc || '';
}

export function getLangToggleLabel(locale = currentLang) {
  return (normalizeLocale(locale) || 'en') === 'zh-CN' ? 'EN' : '中文';
}
