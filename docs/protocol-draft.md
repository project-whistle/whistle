# 开放哨声协议（草案 0.1）/ Open Whistle Protocol (Draft 0.1)

> 状态：草案，字段名和格式欢迎开发者一起讨论，请开 Issue。
> Status: draft. Field names and formats are open for discussion. Please open an Issue.

## 目的 / Purpose

哨声协议规定“哨声”和“响应”长什么样，让任何 app 都能发出和接收哨声。一个人用任何一家 app 吹哨，附近所有接入 app 的响应者都能收到，就像不同公司的电子邮件可以互发。

The protocol defines what a *whistle* (a call for help) and a *response* look like, so that any app can send and receive them. Someone who blows the whistle in one app reaches responders nearby in every connected app, the way email works across providers.

## 一条哨声 / A whistle

```json
{
  "type": "whistle",
  "id": "w_8f3k2...",
  "level": "help_now",
  "started_at": "2026-12-12T23:41:05Z",
  "approx_location": {
    "lat": 40.634,
    "lng": -73.994,
    "precision_m": 400
  },
  "radius_mi": 2,
  "responder_count": 0,
  "origin_app": "example-app",
  "status": "active"
}
```

| 字段 / Field | 说明 | Description |
|---|---|---|
| `level` | 只有两个值：`need_help`（需要帮助）、`help_now`（快来救我） | Two values only: `need_help`, `help_now` |
| `approx_location` | 大概位置，带精度（米） | Approximate location with precision in meters |
| `radius_mi` | 呼叫半径，默认 2 英里，可改 | Call radius, default 2 miles, configurable |
| `responder_count` | 已响应人数 | Number of people who responded |
| `origin_app` | 发出哨声的 app | The app that sent the whistle |
| `status` | 进行中或已结束 | Active or ended |

## 一条响应 / A response

```json
{
  "type": "response",
  "whistle_id": "w_8f3k2...",
  "action": "might_go",
  "note": "off-duty nurse",
  "responded_at": "2026-12-12T23:41:31Z",
  "origin_app": "another-app"
}
```

- `action`：目前只有 `might_go`（我可能会去）。/ Currently only `might_go`.
- `note`：选填的自我描述，最多 20 个字母，不做验证。/ Optional self-description, max 20 characters, not verified.

## 隐私规则 / Privacy rules

- 协议里没有姓名、电话、照片和录像。/ No names, phone numbers, photos or recordings in the protocol.
- 精确位置只在响应者点了 `might_go` 之后，由发起哨声的那家 app 单独发给这个响应者。/ The exact location is sent only after a responder taps `might_go`, directly by the originating app to that responder.
- 哨声结束后，中转站删除精确位置。/ The relay deletes exact locations when a whistle ends.

## 哨声中转站 / The whistle relay

由非营利组织运营、对所有接入 app 免费的中转站。它只做一件事：收到任何一家 app 的哨声，就转给附近所有接入 app 的服务器；响应按同样的路径转回去。它不存录像，不管用户账号。协议预留以后各地自建中转站、按地区互相转发（联邦式）。

A free relay run by a nonprofit. It does one thing: forwards any app's whistle to every connected app's server nearby, and routes responses back the same way. It stores no recordings and holds no user accounts. The protocol leaves room for regional relays that forward to each other (federation).

```mermaid
flowchart LR
  A["App A<br/>person in danger"] -- whistle --> AS["App A server<br/>accounts, recordings"]
  AS -- whistle --> R["Whistle relay<br/>nonprofit, no recordings"]
  R -- whistle --> BS["App B server"]
  BS -- push --> B["App B<br/>nearby responders"]
  B -. might_go .-> BS
  BS -. response .-> R
  R -. response .-> AS
  AS -. responder count .-> A
```

### 接入规则 / Rules for connecting

任何 app 都可以免费接入，但必须遵守，违反就断开接入：

Any app may connect for free, but must follow these rules or be disconnected:

1. 必须把任何一家 app 的哨声转给自己半径内的响应者，不能只推自家的。/ Forward every app's whistles to your responders in range, not only your own.
2. 响应者确认“我可能会去”之前，只分享大概位置。/ Share only the approximate location until a responder taps "might go".
3. 不卖数据，不拿哨声做广告或营销。/ No selling data, no ads or marketing based on whistles.
4. 不广播嫌疑人的长相、照片或悬赏。/ Never broadcast suspect descriptions, photos or bounties.
