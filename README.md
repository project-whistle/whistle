# 哨声 Whistle

**呼叫附近的人到场作证的互助安全 app。免费、无广告、开源。**
**A mutual-aid safety app that calls nearby people to show up and witness. Free, ad-free, open source.**

[中文](#中文) · [English](#english)

---

## 中文

### 这是什么

当你在人少的地方感到人身安全受到威胁，或者看到别人正受到威胁时，按下哨声，手机会通知附近开着哨声通知的普通人赶来（从半英里起，响应的人不够就逐步扩大，最远 5 英里），到场作证。你还可以手动打开哨声，让周围的人听见。

哨声不是报警 app，**也不替代 911**。它要的是人：来的人越多，越安全。很多伤害只敢在没人看见的地方发生，哨声的作用就是让旁观者出现。情况紧急时，请同时用手机自带的紧急呼叫报警。

项目面向在美国的所有人。

### 为什么做

现有的求救工具擅长把消息发给警方或亲友，但没有一个成熟系统能在遇到袭击时，把附近的普通人叫到现场。警察赶到往往需要几分钟，亲友多半离得很远。研究发现，公共场所的冲突里大多数时候至少有一个旁观者会出手，在场的人越多越可能有人出手。哨声想做的，就是让附近的人知道、赶来、被看见。

### 怎么运作

- **吹哨人（受到威胁的当事人，或看到这一幕的旁观者）：**按下按钮，3 秒倒计时后，手机通知附近的人、录音录像并边录边传到云端，语音播报“x 个人已响应，正在过来途中”。两个级别：“需要帮助”和“快来救我”。哨声由吹哨人自己手动打开。关掉哨声或结束求助都要输密码。
- **响应者：**收到哨声，只需要点“我可能会去”。点了之后才看到精确位置。去不去、什么时候靠近，自己判断。路上也可以手动吹哨，告诉别人“我来帮忙”，关掉不用密码。响应者的角色是到场、被看见、必要时录像作证，不需要动手。
- **好友：**可以当面扫码、用手机号或发邀请链接加好友。吹哨时可以选：直接通知范围内的好友（好友能看到具体地址）、逐步通知附近的人，或者两种一起用。
- **危险地段查询：**在社区页按街区格子和时段查过去的哨声次数。次数太少不显示，不按人群分，不给街区打危险等级。

### 项目原则

- **开放哨声协议：**任何 app 都能发出和接收哨声，愿意帮忙的人不被切成小块。
- **开源：**app、服务器和中转站代码全部公开。
- **非营利：**由非营利组织管理协议和中转站，不卖数据、不做广告。
- **不存个人信息：**协议里没有姓名、电话、照片；精确位置只在哨声进行中使用，结束后删除，定期清理定位数据。

### 现状

**开发早期，还不能用来求助。**上面写的是要做成什么样，不是已经做好的功能。设计文档和协议草案已经写好。iOS 原型和后台的代码还在评审，都没有发布；里面的通知、位置、录音录像和手机号都是模拟的，没有接入真实服务。欢迎提意见。

### 文档

- [设计文档 v1.5（中文）](docs/design-v1.5.zh.md)：功能、安全与防滥用、隐私、技术架构、费用、路线图、待解决的问题。
- [开放哨声协议草案（中英）](docs/protocol-draft.md)
- [常见问题（中文）](docs/faq.zh.md)：和 911 的区别、响应者安全、防谎报、隐私和录像、费用、怎么参与。

### 怎么参与

我们最需要愿意动手的人和愿意试点的社区：

- **开发者：**iOS、Android、后端，尤其熟悉后台录音、推送、位置服务的人。
- **设计师：**在紧张、手抖时也能用的界面，多语言。
- **法律和公共安全专业人士：**录音同意、好心人保护等法律问题。
- **试点社区：**社区组织、商会、教会、巡逻队、校园、夜班员工多的餐馆。
- **翻译：**把设计文档翻成英文和其他语言。

想参与或提建议，请[开一个 Issue](../../issues)。也欢迎拿这份设计直接做自己的版本，只要遵守开放协议、能和其他 app 互通。

### 许可证

- 代码：[MIT](LICENSE)
- 文档（`docs/` 文件夹和本 README）：[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，可以自由转载和修改，注明出处即可。

---

## English

### What it is

When you feel physically unsafe in a place with few people around, or see someone else in danger, you press the whistle. Your phone sounds a loud whistle and alerts ordinary people nearby who have whistle alerts turned on (starting within half a mile and widening, up to 5 miles, until enough people respond), so they can come and witness.

Whistle is not a police-reporting app and **does not replace 911**. What it brings is people: the more who show up, the safer everyone is. Much harm happens only where no one is watching; Whistle makes bystanders appear. In an emergency, call 911 with your phone's built-in emergency feature as well.

The project is for everyone in the United States.

### Why

Existing safety tools are good at alerting the police or family, but no established system brings nearby people to the scene during an attack. Police often take minutes to arrive, and family is usually far away. Research shows that in most public conflicts at least one bystander steps in, and more bystanders make it more likely. Whistle helps nearby people know, come, and be seen.

### How it works

- **Whistler (the person in danger, or a bystander who sees it):** press the button; after a 3-second countdown the phone alerts people nearby, records audio and video while uploading to the cloud, and announces "x people have responded and are on the way". Two levels: "Need help" and "Help now". You turn the whistle sound on yourself, by hand. Silencing it or ending the call takes your passcode.
- **Responder:** when a whistle comes in, tap "I might go". Only then do you see the exact location. You decide whether and when to approach. On the way you can turn on a whistle too, to say that help is coming; stopping it takes no passcode. A responder's role is to show up, be seen, and record from a safe distance if needed, never to fight.
- **Friends:** add friends face to face with a QR code, by phone number, or with an invite link. When you whistle, you choose: alert your friends within a set distance right away (friends see the exact address), widen gradually to people nearby, or both.
- **Area lookup:** on the community tab, see how many whistles happened in each block-sized square and time of day. Small counts are hidden, nothing is broken down by group of people, and no area gets a danger rating.

### Principles

- **Open whistle protocol:** any app can send and receive whistles, so willing helpers aren't split across walled-off apps.
- **Open source:** app, server and relay code are all public.
- **Nonprofit:** the protocol and relay are run by a nonprofit. No selling data, no ads.
- **No personal data:** no names, phone numbers or photos in the protocol; exact locations are used only during an active whistle, deleted afterwards, and location data is purged on a schedule.

### Status

**Early development. Do not rely on it for help yet.** The above describes what we are building, not what already works. The design document and protocol draft are written. Code for an iOS prototype and a backend is under review and not released; its notifications, location, recording and phone numbers are simulated and not connected to real services. Feedback is welcome.

### Documents

- [Design document v1.5 (Chinese)](docs/design-v1.5.zh.md): features, safety and abuse prevention, privacy, architecture, costs, roadmap, open questions. An English translation is welcome.
- [Open Whistle Protocol draft (Chinese and English)](docs/protocol-draft.md)
- [FAQ (Chinese)](docs/faq.zh.md): how it differs from 911, responder safety, false alarms, privacy and video, costs, how to help. An English translation is welcome.

### Get involved

We most need people who want to build and communities willing to pilot:

- **Developers:** iOS, Android, backend; especially background audio, push notifications and location services.
- **Designers:** an interface usable under stress with shaking hands; multiple languages.
- **Legal and public safety professionals:** recording consent, Good Samaritan protections and other legal questions.
- **Pilot communities:** community groups, business associations, churches, neighborhood patrols, campuses, restaurants with night-shift staff.
- **Translators:** help translate the design document into English and other languages.

To join or share ideas, please [open an Issue](../../issues). You're also welcome to build your own version from this design, as long as it follows the open protocol and works with other apps.

### License

- Code: [MIT](LICENSE)
- Documentation (the `docs/` folder and this README): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), free to share and adapt with attribution.
