# 开放哨声协议（草案 0.2）/ Open Whistle Protocol (Draft 0.2)

> 状态：草案，字段名和格式欢迎开发者一起讨论，请开 Issue。
> Status: draft. Field names and formats are open for discussion. Please open an Issue.
>
> 0.2（2026-12-14）：加入“随身按钮接口”、逐步扩大的通知范围和响应者方向。/ Added the wearable button interface, the expanding alert range and the responder approach direction.
> 0.1（2026-12-13）：哨声、响应和中转站。/ Whistle, response and relay.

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
  "radius_mi": 0.5,
  "responder_count": 0,
  "origin_app": "example-app",
  "status": "active"
}
```

| 字段 / Field | 说明 | Description |
|---|---|---|
| `level` | 只有两个值：`need_help`（需要帮助）、`help_now`（快来救我） | Two values only: `need_help`, `help_now` |
| `approx_location` | 大概位置，带精度（米） | Approximate location with precision in meters |
| `radius_mi` | 当前通知半径，从 0.5 英里起逐步扩大，最大 5 英里（见下文） | Current alert radius, starts at 0.5 miles and widens up to 5 miles (see below) |
| `responder_count` | 已响应人数 | Number of people who responded |
| `origin_app` | 发出哨声的 app | The app that sent the whistle |
| `status` | 进行中或已结束 | Active or ended |

哨声可以由受到威胁的当事人发出，也可以由看到这一幕的旁观者发出。协议里不加区分两者的字段：按哨声时不问，吹哨人可以在事后说明里选填。/ A whistle can be sent by the person in danger or by a bystander who sees it. The protocol has no field to tell the two apart: the app doesn't ask when the whistle is pressed, and the whistler can say which they were in the optional note afterwards.

## 通知范围逐步扩大 / Expanding alert range

通知范围不是固定半径，而是按响应人数一步步扩大：

1. 起点：取能包含至少 10 个开着通知的哨声用户的半径，最小 0.5 英里。用户稀少时起点可以更大。/ Start with the smallest radius that covers at least 10 whistle users with alerts on, and no less than 0.5 miles. Where users are sparse, the start can be larger.
2. 每 10 秒检查一次：响应（`might_go`）少于 10 个，就把 `radius_mi` 加 0.5 英里，发一条更新。收到更新的服务器只通知新圈进来的人，不重复推送。/ Every 10 seconds: if fewer than 10 people have responded (`might_go`), add 0.5 miles to `radius_mi` and send an update. Servers that receive the update alert only newly covered users and never alert anyone twice.
3. 停止扩大：响应达到 10 个，或 `radius_mi` 到 5 英里。/ Stop when 10 people have responded or `radius_mi` reaches 5 miles.

这些数字是默认值，试点时可能调整。待讨论：计算起点要知道附近开着通知的人数，建议各 app 只报告按街区格子汇总的人数，不报个人位置。/ These numbers are defaults and may change during pilots. Open question: choosing the start radius needs the number of users with alerts on nearby. We suggest each app reports only counts per neighborhood grid cell, never individual locations.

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

## 响应者方向 / Approach direction

吹哨人能看到响应者从哪个方向过来，比如“3 人从北边过来，约 0.3 英里”。响应者的位置不进协议：响应者那家 app 用吹哨人的最新位置和响应者自己的位置算出方向和距离，只回传这两个数，不存。

The person who blew the whistle can see where responders are coming from, for example "3 people coming from the north, about 0.3 miles away". Responder locations never enter the protocol: the responder's app computes direction and distance from the whistler's latest location and its own, sends back only those two values, and stores nothing.

```json
{
  "type": "approach",
  "whistle_id": "w_8f3k2...",
  "from": "N",
  "distance_mi": 0.3,
  "updated_at": "2026-12-12T23:43:02Z",
  "origin_app": "another-app"
}
```

- `from`：八个方位之一：N、NE、E、SE、S、SW、W、NW。/ One of eight directions: N, NE, E, SE, S, SW, W, NW.
- `distance_mi`：取整到 0.1 英里。/ Rounded to 0.1 miles.

## 隐私规则 / Privacy rules

- 协议里没有姓名、电话、照片和录像。/ No names, phone numbers, photos or recordings in the protocol.
- 精确位置只在响应者点了 `might_go` 之后，由发起哨声的那家 app 单独发给这个响应者，之后持续发送吹哨人的最新位置。/ The exact location is sent only after a responder taps `might_go`, directly by the originating app to that responder, followed by the whistler's latest location.
- 响应者的位置不进协议，只回传方向和距离。/ Responder locations never enter the protocol; only direction and distance are sent back.
- 哨声结束后，中转站删除精确位置。吹哨位置和轨迹由吹哨人所用的 app 按设计文档保存，中转站不存。/ The relay deletes exact locations when a whistle ends. The whistler's own app keeps the whistle location and track as the design document describes; the relay keeps neither.
- 事后说明和外貌描述不经过协议，由各家 app 自己保存和显示。/ Post-event notes and appearance descriptions do not go through the protocol; each app stores and shows its own.

## 哨声中转站 / The whistle relay

由非营利组织运营、对所有接入 app 免费的中转站。它只做一件事：收到任何一家 app 的哨声，就转给附近所有接入 app 的服务器；响应按同样的路径转回去。它不存录像，不管用户账号。协议预留以后各地自建中转站、按地区互相转发（联邦式）。

A free relay run by a nonprofit. It does one thing: forwards any app's whistle to every connected app's server nearby, and routes responses back the same way. It stores no recordings and holds no user accounts. The protocol leaves room for regional relays that forward to each other (federation).

```mermaid
flowchart LR
  A["App A<br/>whistler"] -- whistle --> AS["App A server<br/>accounts, recordings"]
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

1. 必须把任何一家 app 的哨声转给自己通知范围内的响应者，不能只推自家的。/ Forward every app's whistles to your responders within the alert range, not only your own.
2. 响应者确认“我可能会去”之前，只分享大概位置。/ Share only the approximate location until a responder taps "might go".
3. 不卖数据，不拿哨声做广告或营销。/ No selling data, no ads or marketing based on whistles.
4. 哨声和响应里不带嫌疑人的长相、照片或悬赏。/ No suspect descriptions, photos or bounties in whistles or responses.

## 随身按钮接口（草案）/ Wearable button interface (draft)

这一部分规定随身蓝牙按钮或警报器怎样告诉手机“按下了”。任何厂家的按钮只要实现它，就能连上任何一个支持哨声协议的 app，不绑定某一家厂商。它只在按钮和用户自己的手机之间使用，不经过中转站，也不改变上面的哨声格式。UUID 和字节格式待定，欢迎硬件开发者一起讨论。

This part defines how a wearable Bluetooth button or alarm tells the user's own phone that it was pressed. Any manufacturer's button that implements it works with any app that supports the Whistle protocol. It runs only between the button and that phone, never through the relay, and does not change the whistle format above. UUIDs and byte layouts are to be decided; hardware developers are welcome to join the discussion.

### 蓝牙服务 / Bluetooth services

按钮使用低功耗蓝牙（BLE）。/ The button uses Bluetooth Low Energy (BLE).

| 服务 / Service | 说明 | Description |
|---|---|---|
| 哨声按钮服务（自定义，UUID 待定）/ Whistle Button Service (custom, UUID TBD) | 按钮事件（通知）和手机反馈（写入） | Button events (notify) and phone feedback (write) |
| 电量服务 / Battery Service (0x180F) | 蓝牙标准服务，报告电量 | Standard service, reports battery level |
| 设备信息服务 / Device Information Service (0x180A) | 蓝牙标准服务，厂商、型号、固件版本 | Standard service: manufacturer, model, firmware |

### 按钮事件 / Button events

按钮每发生一次事件，就通过“通知”发给手机。下面是逻辑字段，实际字节格式待定。

The button sends each event to the phone as a notification. Logical fields are shown below; the byte layout is TBD.

```json
{
  "event": "hold",
  "seq": 1042
}
```

| `event` | 含义 | 默认动作（用户可改） | Default action (user can change) |
|---|---|---|---|
| `click` | 单击 | 不发哨声；按钮震动或闪灯，表示和手机连接正常 | No whistle; button vibrates or blinks to confirm the link |
| `double_click` | 双击 | 默认不用，留给用户自定义 | Unused by default, left for the user |
| `triple_click` | 连按三下 | 发出 `help_now`（快来救我） | Send `help_now` |
| `hold` | 长按 2 秒以上 | 发出 `need_help`（需要帮助） | Send `need_help` |
| `alarm_on` | 警报被触发，例如拔掉插销 | 发出 `help_now` | Send `help_now` |
| `alarm_off` | 警报停止 | 不结束哨声 | Does not end the whistle |
| `battery_low` | 电量低 | 提醒用户充电或换电池 | Remind the user to charge or replace the battery |

- `seq`：递增序号，每个事件加一。/ Increasing sequence number, plus one per event.
- 事件对应哪个紧急级别，由手机 app 决定，用户可以在设置里改。/ The phone app maps events to levels; the user can change the mapping.

### 手机反馈 / Phone feedback

手机可以写入一个反馈值，让按钮震动或闪灯。具体的震动和灯光样式由厂商决定。

The phone can write a feedback value so the button vibrates or blinks. The exact pattern is up to the manufacturer.

| 值 / Value | 含义 | Meaning |
|---|---|---|
| `countdown` | 倒计时开始，再按一次可以取消 | Countdown started; press again to cancel |
| `whistle_sent` | 哨声已发出 | Whistle sent |
| `responder_joined` | 有人响应了 | Someone responded |
| `cancelled` | 倒计时内已取消，没有发出 | Cancelled during the countdown; nothing was sent |

### 规则 / Rules

1. 必须加密配对（BLE 安全连接），手机只接受自己配对过的按钮的事件。/ Pairing must be encrypted (LE Secure Connections). The phone accepts events only from buttons it has paired with.
2. 手机丢弃序号重复或倒退的事件，防止有人录下信号重放、远程假触发。/ The phone drops events whose `seq` repeats or goes backwards, to block replayed signals.
3. 按钮触发同样有 3 秒倒计时，手机用震动和提示音表示；倒计时内再按一次就取消，不需要密码。/ Button triggers get the same 3-second countdown, shown by vibration and sound; pressing again during the countdown cancels without a passcode.
4. 按钮不能结束哨声。结束只能在手机上输入解除密码。`alarm_off` 只表示警报器本身停了。/ A button can never end a whistle. Only the disarm passcode on the phone can. `alarm_off` only means the alarm itself stopped.
5. 按钮和手机断开时，手机提醒用户，但不自动发出哨声。/ If the button disconnects, the phone warns the user but does not send a whistle.
6. 事件里没有位置、姓名或任何个人信息。位置由手机在发出哨声时加上。/ Events carry no location, name or personal data. The phone adds the location when it sends a whistle.

### 平台限制（待验证）/ Platform limits (to be verified)

- iPhone：app 声明蓝牙后台模式后，按钮事件会在后台唤醒 app 大约 10 秒，足够发出哨声。用户手动划掉 app 后，iOS 不会因按钮事件重新打开它。苹果工程师在开发者论坛说明，蓝牙事件不能让 app 在后台开始录音。/ iPhone: with the Bluetooth background mode, a button event wakes the app for about 10 seconds, enough to send a whistle. If the user force-quits the app, iOS will not relaunch it for button events. An Apple engineer stated on the developer forums that a Bluetooth event cannot start audio recording in the background.
- Android：用配套设备管理（Companion Device Manager）配对后，app 可以从后台启动前台服务；但从安卓 14 起，后台不能新开带麦克风或摄像头的前台服务。/ Android: with Companion Device Manager pairing, the app may start a foreground service from the background, but since Android 14 a background app cannot start a foreground service that uses the microphone or camera.
- 详见设计文档“一键发出哨声：手机快捷方式和随身按钮”一节。/ See the design document, section “一键发出哨声：手机快捷方式和随身按钮”, for sources and details.
