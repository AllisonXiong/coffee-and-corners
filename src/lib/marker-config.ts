// 咖啡页标记的全部尺寸参数都在这个文件里。
// 想调大小只改这里；地图标记、选中效果、点击热区和底部卡片都读取这些数值。

/**
 * 总体大小倍率。所有咖啡页图标（小熊、杯子、小熊抱杯、Blue Bottle 瓶子）一起乘以这个数。
 * 1.0 是默认；改成 1.2 整体大 20%，改成 0.8 整体小 20%。
 */
export const GLOBAL_SIZE_MULTIPLIER = 0.8;

/**
 * 各图标在 zoom 5 时的基础高度（CSS 像素，含图标自带的白色外描边）。
 * 数值越大该图标越大；只改某一项就只影响那一种图标。
 */
export const BASE_HEIGHT_PX = {
  /** 小熊：只有 O 去过的普通咖啡店。 */
  bear: 40,
  /** 咖啡杯：只有 K 去过的普通咖啡店，以及还没人去过的空心杯。 */
  cup: 40,
  /** 小熊抱杯：O 和 K 都去过的普通咖啡店。 */
  bearCup: 40,
  /** Blue Bottle 瓶子：空瓶、半满、满瓶都用这个高度。 */
  bottle: 40,
} as const;

/**
 * 随地图缩放的倍率，每一项是 [zoom, 倍率]，相邻两项之间线性插值。
 * 小于第一项的 zoom 用第一项的倍率，大于最后一项（zoom 11）的用最后一项封顶。
 * 把倍率改大，该缩放级别下图标更大；增加或删除一项可以改变变化的节奏。
 */
export const ZOOM_SCALE_STOPS: [zoom: number, scale: number][] = [
  [3, 0.8],
  [5, 1.0],
  [8, 1.1],
  [11, 1.15],
];

/**
 * 点击热区比图标本身每一边多出的像素。热区随图标一起变大，始终比图标大这一圈。
 * 改大更容易点中，但相邻标记更容易互相抢点击；改小则要点得更准。
 */
export const HIT_AREA_PADDING_PX = 10;

/**
 * 选中时图标放大的倍率（只放大内部图片，标记位置不动）。
 * 1.15 表示大 15%；改成 1 就是选中时不放大、只发光。
 */
export const SELECTED_SCALE = 1.15;

/**
 * Blue Bottle 瓶子蓝色轮廓在最小显示尺寸下的最小粗细（像素）。
 * 改大轮廓更粗更清楚，改小轮廓更细；低于 1.5 在缩小时容易发虚。
 */
export const MIN_STROKE_PX = 1.5;

/**
 * Blue Bottle 瓶子白色外描边在 zoom 5 时的粗细（像素）。
 * 改大白边更明显，改成 0 就没有白边。
 */
export const BOTTLE_OUTLINE_PX = 1.5;

/**
 * 图标下方的柔和阴影：blurPx 越大越虚越散，offsetYPx 越大阴影越往下，color 控制深浅。
 * 阴影是显示时加上去的，不会改动图片本身。
 */
export const MARKER_SHADOW = { blurPx: 2.5, offsetYPx: 1, color: "rgba(74, 44, 33, 0.38)" } as const;

/**
 * 地图上绘制图标时最高使用的屏幕像素密度。
 * 改大在高清屏上更锐利但更占内存，改小更省内存但可能略糊。
 */
export const MAX_RENDER_PIXEL_RATIO = 3;

/** 底部卡片里咖啡图标的高度（像素）。改大改小只影响卡片，不影响地图。 */
export const CARD_ICON_HEIGHT_PX = 32;

/**
 * 相距多少像素以内的咖啡店合并成一个数字圆圈。
 * 改大更早合并（地图更干净），改小更晚合并（更多单独图标）。
 */
export const CLUSTER_GROUP_RADIUS_PX = 35;

/**
 * 数字圆圈的半径（像素）：少于 mediumFrom 家用 small，少于 largeFrom 家用 medium，其余用 large。
 * 改大圆圈更大；改两个门槛可以调整什么时候换成更大的圆圈。
 */
export const CLUSTER_CIRCLE = { small: 18, medium: 20, large: 23, mediumFrom: 10, largeFrom: 50 } as const;
