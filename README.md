# Clash 订阅转换器

自部署的代理订阅转换服务：把订阅转换为带智能分组与分流规则的 Clash / Surge 配置，
并提供 Web 配置界面。订阅数据全程在本机处理，不经过任何第三方服务器。

## 特性

- **多协议支持** — 14 种代理协议，自动识别 Base64 / YAML 格式
- **智能分组** — 按节点名称识别 35 个地区，支持地区组与规则组两级结构
- **18 组分流规则** — 覆盖 AI、流媒体、游戏、社交通讯等主流服务
- **Web 配置界面** — 可视化调整节点过滤、分组策略、规则与排除关键词
- **OpenClash 兼容** — 提供 `/sub` 端点，直接填入 OpenClash 即可使用
- **订阅信息透传** — 转发流量 / 到期 / 官网 / 订阅名，客户端正常显示订阅详情
- **拉取 UA 可配置** — 可透传客户端 UA 或指定预设，避免订阅源误判为订阅地址泄漏

## 部署

### 环境要求

- Node.js ≥ 18（依赖内置 `fetch` 与 `AbortSignal.timeout`）
- pnpm ≥ 8

### 安装与启动

```bash
git clone https://github.com/git-xiaoan/clash-sub-converter.git
cd clash-sub-converter
pnpm install

pnpm start        # PM2 启动
pnpm run restart  # 重启
pnpm run stop     # 停止
pnpm run log      # 查看日志
pnpm run status   # 状态
```

启动后终端会打印访问地址，浏览器打开即是配置页。

### 启动参数（config/.env）

监听地址、端口、子路径、反向代理从 `config/.env` 读取（该文件已 gitignore）。
首次部署复制模板：

```powershell
Copy-Item .env.example config/.env
```

```ini
# config/.env
HOST=0.0.0.0        # 0.0.0.0 = 局域网可访问；只给本机用则填 127.0.0.1
PORT=25500
BASE_PATH=          # 挂在 /clash 下时填 /clash，直连留空
TRUST_PROXY=        # 前面有 nginx 时填 loopback
```

优先级：**真实环境变量 > `config/.env` > 代码内默认值**。修改后需重启进程。

### 反向代理

前面有 Nginx / Caddy 时，把 `HOST` 设为 `127.0.0.1`、`TRUST_PROXY` 设为 `loopback`：

```ini
HOST=127.0.0.1
TRUST_PROXY=loopback
```

```nginx
location / {
    proxy_pass http://127.0.0.1:25500;
    proxy_set_header Host              $host;      # 必须保留原始 Host
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host  $host;
    proxy_read_timeout 60s;
}
```

> `Host` 与 `X-Forwarded-Host` 必须保留原始域名 —— 写接口用 `Origin` 校验来源，
> 被改写后页面保存会返回 403。
>
> 子路径部署时 `BASE_PATH=/clash`，且 `proxy_pass` 结尾必须带 `/clash`
> （`proxy_pass http://127.0.0.1:25500/clash;`）。

### 环境变量

常用的几项可写进 `config/.env`，不设时使用默认值：

| 变量 | 默认 | 作用 |
|---|---|---|
| `HOST` | `0.0.0.0` | 监听地址 |
| `PORT` | `25500` | 监听端口 |
| `BASE_PATH` | 空 | 子路径部署，如 `/clash` |
| `TRUST_PROXY` | 关闭 | 反向代理信任策略（`loopback` / 网段 / 跳数） |
| `MAX_SUB_URLS` | `10` | 单次请求最多接受的订阅份数 |
| `SUB_TOTAL_TIMEOUT_MS` | `60000` | 拉取全部订阅的总耗时预算 |
| `MAX_SUB_BYTES` | `32MB` | 单份订阅正文体积上限 |
| `MAX_CONCURRENT_CONVERTS` | `4` | 同时进行的转换请求数，超出返回 503 |
| `BODY_LIMIT` | `10mb` | 配置页保存时的请求体上限 |
| `LOG_LEVEL` / `LOG_CONSOLE_LEVEL` | `debug` / `info` | 写盘与控制台的日志级别 |
| `LOG_MAX_BYTES` / `LOG_MAX_FILES` | `5MB` / `3` | 日志轮转阈值与保留份数 |
| `CONFIG_PATH` / `RULES_PATH` | `config/default.json` / `config/rules.json` | 用户配置写路径 |

## 在 OpenClash 中使用

1. 启动本服务
2. OpenClash → 订阅编辑 → **勾选「在线订阅转换」**
3. **订阅转换服务地址**填 `http://你的IP:25500/sub`（只填到 `/sub`）
4. **订阅地址**填你的原始订阅链接
5. **订阅转换模板**必须选一个具体模板（内容会被忽略，但留空则不会转换）

详细步骤与常见报错见配置页「① 使用说明」。

## 配置界面

浏览器打开根路径即是配置页，顶部三个页面：

| 页 | 内容 |
|---|---|
| ① 使用说明 | 接入步骤、接口参数、常见问题 |
| ② 过滤与拉取 | 隐藏国内 / 国际节点、排除关键词、拉取 UA |
| ③ 分组与规则 | 分组表格（筛选 / 搜索 / 启用 / 删除 / 分页），新建自定义分组，弹窗内逐条编辑规则并探测域名连通性 |

改动自动保存，无需重启。

## 文档

| 文档 | 内容 |
|---|---|
| [接口文档](docs/接口文档.md) | `/sub` 与 `/api/*` 参数、响应结构 |
| [配置文件格式说明](docs/配置文件格式说明.md) | 输入订阅格式、输出配置、分组与规则结构 |
| [代理协议解析](docs/代理协议解析.md) | 14 种协议的解析结果字段 |
| [主流程详解](docs/主流程详解.md) | 从订阅 URL 到 Clash YAML 的完整流程 |
| [配置组装详解](docs/配置组装详解.md) | 配置组装细节 |
| [数据流架构](docs/数据流架构.md) | 模块职责与调用链 |
| [日志与排查](docs/日志与排查.md) | 日志格式、级别控制、常见问题排查 |

## 目录结构

```
.env.example          启动参数模板
resources/            内置资源（只读）
  default.json        出厂配置基线
  rules/*.json        规则分组定义
  regions.json        地区识别关键词
  agent.json          拉取 UA 预设
config/               运行时配置（已 gitignore）
  .env                启动参数
  default.json        用户增量（removed / overrides / custom）
  rules.json          规则覆盖
src/                  源码（server / web / parser / rules / groups / converter / config / http / logger / utils）
docs/                 文档
```

## 配置模型

用户配置只记录对出厂目录的增删改，生效清单实时合并：

```
出厂目录（内置分组 + resources/rules/*.json）− removed + overrides + custom
```

- 与出厂值相同的字段不落盘，升级替换 `resources/` 后未被覆盖的部分自动生效
- 新增规则文件重启即出现；删除的分组可在页面恢复
- 恢复出厂配置：删掉 `config/default.json` 与 `config/rules.json`，或点页面「恢复默认配置」
