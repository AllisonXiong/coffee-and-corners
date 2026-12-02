# Coffee & Corners

*Two halves of a map.* &nbsp;·&nbsp; *地图的两半。*

**English** · [简体中文](#简体中文)

Live app / 在线体验: <https://coffee-and-corners.lovable.app>

---

## English

### Overview

Coffee & Corners is a shared check-in map for two people. Each person records the cafés and the places they have been, and the map shows, at a glance, where each of them has been and where they have been together. It began as a personal project for two people and is still developed in that spirit: small, warm and deliberately focused.

The interface is in English, with a Simplified Chinese option.

<!-- Add 2–3 screenshots here, e.g. docs/screenshots/coffee.png and docs/screenshots/travel.png -->

### Features

**Shared map for two**
- One map per account, with at most two members. Members are identified by slot (creator and joiner), not by display letter.
- Each member has a letter and a colour. A place is shown as visited by one member, or by both.
- Changes sync in real time between members.
- Row-level security: only members of a map can read or write its data.

**Coffee layer**
- Cafés as markers, with check-in status per member (neither, one, or both).
- A preloaded Blue Bottle catalogue covering the United States and parts of Asia. The list is compiled from public sources and may be incomplete; unlisted stores can be added.
- Search by name through Google Places, with the result shown as a draft that is only saved when the user confirms. Manual placement on the map is available as a fallback.
- Marker clustering at low zoom, and marker size that scales with zoom.

**Travel layer**
- Cities as markers, with a first-visited date and a note for each.
- Tap an existing city label to add that city, or tap open land to select a region and see the cities inside it.
- Province and state regions are tinted by visit status, with outlines that fade in by zoom level.
- Names are shown in a single language at a time, and the density of labels follows the zoom level.

**General**
- Draft-first flow: picking a place creates an in-memory draft; nothing is written until the user chooses Add or Save, so cancelling leaves no trace.
- Undo is a soft delete: nothing is permanently removed.
- Bilingual interface (English / Simplified Chinese).
- Search requests are rate-limited per user in the database, and the Google API key is only used on the server.

### Tech stack

| Area | Choice |
|---|---|
| App framework | React 19, TanStack Start / Router / Query, TypeScript |
| Styling | Tailwind CSS 4, Radix UI |
| Backend | Supabase on Lovable Cloud: Auth, Postgres, Realtime, Row-Level Security |
| Map rendering | MapLibre GL JS with OpenFreeMap tiles |
| Geography | Natural Earth country and admin-1 boundaries (TopoJSON, loaded lazily), Turf.js |
| Place search | Google Places API (New), called from a server function; Photon for reverse geocoding |
| Tests | Vitest, Testing Library |

A few design decisions are recorded in [`AGENTS.md`](./AGENTS.md): map lifecycle goes through database functions (`create_map`, `join_map`) that enforce the two-member limit; places and visits use soft deletes; status rules live in a single, tested module; Google lookups run only on explicit user actions to avoid unnecessary charges.

### Getting started

Requirements: Node.js 20+ (or Bun).

```sh
git clone https://github.com/AllisonXiong/coffee-and-corners.git
cd coffee-and-corners
npm install        # or: bun install
npm run dev
```

Other scripts: `npm run build`, `npm run test`, `npm run lint`.

Configuration:
- The checked-in `.env` contains the Supabase URL and publishable key of the hosted backend. These values are public by design and are also served to every browser.
- Google Places search needs a server-side API key, stored as a secret and never exposed to the browser. Without it the app falls back to manual placement.
- To run an independent instance, create your own Supabase project, apply the migrations in `supabase/migrations/`, and point the environment variables to it.

### Project status

This is a personal project under active development. Planned work is tracked in [`roadmap.md`](./roadmap.md).

### Data sources and credits

- Map tiles and styles: [OpenFreeMap](https://openfreemap.org/), using data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- Map rendering: [MapLibre GL JS](https://maplibre.org/)
- Boundaries: [Natural Earth](https://www.naturalearthdata.com/) (public domain)
- Geocoding: [Photon](https://photon.komoot.io/) by Komoot
- Place search: Google Places API
- Backend: [Supabase](https://supabase.com/)

### Notices

- Blue Bottle Coffee is a trademark of its owner. This project is independent and is not affiliated with, sponsored by or endorsed by Blue Bottle Coffee. The store list is compiled from public sources and is not an official list.
- Developed with AI assistance (Lovable, Claude). Product design, requirements, review and iteration by the author.

### License

Source code: MIT (add a `LICENSE` file). Illustrations and icons: © the author, all rights reserved.

---

## 简体中文

**[English](#english)** · 简体中文

### 简介

Coffee & Corners 是一张两个人共享的打卡地图。每个人记录自己去过的咖啡店和城市，地图会一眼显示谁去过哪里，以及你们一起去过的地方。它最初是为两个人做的个人项目，今天仍然保持这个初衷：小而温暖，功能聚焦。

界面默认是英文，可切换为简体中文。

<!-- 在这里添加 2–3 张截图，例如 docs/screenshots/coffee.png 和 docs/screenshots/travel.png -->

### 功能

**两人共享的地图**
- 每个账号一张地图，最多两位成员。成员按位置（创建者、加入者）区分，而不是按显示的字母。
- 每位成员有自己的字母和颜色。一个地点会显示为“某一人去过”或“两人都去过”。
- 成员之间实时同步。
- 行级权限（RLS）：只有该地图的成员才能读写它的数据。

**咖啡层**
- 咖啡店以标记显示，按成员记录打卡状态（都没去过、一人去过、两人都去过）。
- 预置了 Blue Bottle 门店名单，覆盖美国和亚洲部分地区。名单来自公开资料，可能不完整；缺少的门店可以自己添加。
- 通过 Google Places 按名称搜索，结果先以草稿显示，确认后才保存；也可以在地图上手动放置。
- 缩小时标记自动聚合，放大时标记大小随缩放变化。

**旅行层**
- 城市以标记显示，每个城市可记录第一次去的日期和备注。
- 点击地图上已有的城市名可直接添加该城市；点击空白陆地可选中一个区域，并查看其中的城市。
- 省、州级区域按打卡状态着色，边界线随缩放级别逐渐显现。
- 地名一次只显示一种语言，标签的疏密随缩放级别变化。

**通用**
- 草稿优先：选中一个地点只会在内存里创建草稿，只有点“添加”或“保存”才会写入，取消不会留下任何痕迹。
- 撤销是软删除：不会永久移除数据。
- 中英双语界面。
- 搜索请求在数据库层按用户限流，Google API 密钥只在服务端使用。

### 技术栈

| 方面 | 选择 |
|---|---|
| 应用框架 | React 19、TanStack Start / Router / Query、TypeScript |
| 样式 | Tailwind CSS 4、Radix UI |
| 后端 | Lovable Cloud 上的 Supabase：认证、Postgres、实时同步、行级权限 |
| 地图渲染 | MapLibre GL JS + OpenFreeMap 底图 |
| 地理数据 | Natural Earth 国家和一级行政区边界（TopoJSON，按需加载）、Turf.js |
| 地点搜索 | Google Places API（New），在服务端函数中调用；Photon 用于反向地理编码 |
| 测试 | Vitest、Testing Library |

一些设计决定记录在 [`AGENTS.md`](./AGENTS.md) 中：地图的创建和加入只通过数据库函数（`create_map`、`join_map`）完成，由它们保证“最多两人”；地点和打卡使用软删除；状态规则集中在一个经过测试的模块里；只有用户明确操作时才调用 Google，避免不必要的费用。

### 快速开始

环境要求：Node.js 20 及以上（或 Bun）。

```sh
git clone https://github.com/AllisonXiong/coffee-and-corners.git
cd coffee-and-corners
npm install        # 或：bun install
npm run dev
```

其他脚本：`npm run build`、`npm run test`、`npm run lint`。

配置说明：
- 仓库中的 `.env` 包含线上后端的 Supabase 地址和 publishable 公钥。这些值本来就是公开的，每个访问网站的浏览器都会收到它们。
- Google Places 搜索需要一个服务端 API 密钥，以 secret 的形式保存，不会暴露给浏览器。没有它时，应用会退回到手动放置。
- 如果想运行一个独立的实例，请创建你自己的 Supabase 项目，执行 `supabase/migrations/` 中的迁移，并把环境变量指向它。

### 项目状态

这是一个个人项目，仍在持续开发。后续计划记录在 [`roadmap.md`](./roadmap.md) 中。

### 数据来源与致谢

- 地图底图与样式：[OpenFreeMap](https://openfreemap.org/)，数据 © [OpenStreetMap](https://www.openstreetmap.org/copyright) 贡献者
- 地图渲染：[MapLibre GL JS](https://maplibre.org/)
- 边界数据：[Natural Earth](https://www.naturalearthdata.com/)（公有领域）
- 地理编码：Komoot 的 [Photon](https://photon.komoot.io/)
- 地点搜索：Google Places API
- 后端：[Supabase](https://supabase.com/)

### 声明

- Blue Bottle Coffee 是其所有者的商标。本项目是独立项目，与 Blue Bottle Coffee 没有关联，也未获其赞助或认可。门店名单来自公开资料，不是官方名单。
- 本项目在 AI 辅助下开发（Lovable、Claude）。产品设计、需求、审核与迭代由作者完成。

### 许可证

源代码：MIT（需要添加 `LICENSE` 文件）。插画和图标：© 作者，保留所有权利。
