# Coffee And Corners

做一个情侣共用的「世界打卡地图」网页应用，界面语言是英文（可切换简体中文），风格可爱、温柔、手账感。

 

## 用户与数据

- 用 Lovable Cloud（Supabase）做登录和数据库，邮箱 magic link 登录。

- 两个人共享同一张地图：第一个人注册后创建一个「我们的地图」，生成 6 位邀请码，第二个人输入邀请码加入。一张地图最多 2 个成员。

- 每个成员设置一个单字母代号（我是 O，他是 K），显示在头像和标记上。

- 每个地点对每个成员分别记录「去过」状态，互相独立：

  - 只有 O 去过 → 状态 O

  - 只有 K 去过 → 状态 K

  - 两人都去过 → 状态 OK

- 数据要实时同步（Supabase realtime），他在美国打卡，我这边地图立刻更新。

- 写好 RLS：只有地图成员能读写这张地图的数据。

 

## 配色（全局统一）

- O（只有我）：薄荷色 #9FE3C6，文字 #1F5C46

- K（只有他）：深巧克力色 #4A2C21，文字奶油白 #FFF4E6

- OK（都去过）：柔和黄 #FFE49A，文字深棕 #5A3A12

- 没去过：浅灰填充 + 灰色描边

- 页面背景奶油色 #FFF9F0，圆角大，阴影柔和

 

## 地图

- 用 MapLibre GL JS，底图用 OpenFreeMap 的 "positron" 或 "liberty" 样式（免费、不用 API key）。把陆地、水体颜色调成奶油色和浅蓝色，弱化道路，让它更像手绘地图。

- 地图全屏显示，打开时默认视图是美国本土（大约 bounds [[-125,24],[-66,50]]）。

- 顶部是悬浮的分段切换：「☕ 咖啡」「✈️ 旅行」，切换两个图层。

- 右上角显示两人头像和统计。

 

## 旅行层（城市级）

- 地点单位是城市。添加城市时用搜索框，数据来自 Photon geocoding API（https://photon.komoot.io，免费、不用 key），只保留 city/town 类型结果，保存城市名、国家、国家代码和坐标。

- 每个去过的城市按配色填充底色。

- 圆心放一个可爱字体的标签，写 O、K 或 OK，用对应的文字颜色。

- 去过的城市所在的国家，填一层很淡的颜色（透明度 0.18）。国家边界用 Natural Earth 110m countries GeoJSON 作为本地静态文件。国家颜色取该国所有城市状态中「最高级」的那个：OK > O 或 K。O 和 K 都有时显示 OK 的颜色。

- 点击城市弹出底部卡片：城市名、国家、两个大按钮「O 我去过」「K 他去过」（只能切换自己那一个，另一个只读显示），以及日期和备注。

 

## 咖啡层

- 每家咖啡店是一个标记。K去过的，Blue Bottle 用 Blue Bottle 官方 logo，其他咖啡店用一个冒热气的咖啡杯 SVG 图标；O去过的是小熊图案svg图标。

- 图标下方挂一个圆角小徽章，写 O / K / OK，颜色按状态。没人去过就不显示徽章，Blue Bottle 图标显示成空心。

- 两人都去过的店，图标右上角加一颗小熊棉花糖 SVG（粉白色圆脸、两只耳朵、小黑豆眼、粉鼻子）。

- 缩小时标记要聚合（用 MapLibre 的 cluster），聚合圆上显示「已去 / 总数」。

- 顶部统计：「Blue Bottle：O x · K y · OK z / 总数」和「其他咖啡店 n 家」。

- 点击标记弹出底部卡片：店名、地址、「在 Google 地图打开」链接、O/K 两个打卡按钮、日期、备注。

 

## 网页端优先

- 后续可能需要在移动端用。

- 右下角悬浮按钮「＋ 添加」，按当前图层弹出添加城市或添加咖啡店。

 

先把以上做出来。咖啡店的搜索和 Blue Bottle 门店数据下一步再加，这一步咖啡店先支持「在地图上长按放置 + 手填店名」。

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://coffee-and-corners.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6f9a1018-155f-4bbc-907a-94fd5c94b06f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
