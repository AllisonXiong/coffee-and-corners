// The one place for the app's name and tagline: pages, i18n and head tags read from here.
// Head tags and React escape "&" when rendering HTML, so write it plainly here.
export const APP_NAME = "Coffee & Corners";
export const APP_TAGLINE = "Two halves of a map";
export const APP_TAGLINE_ZH = "当我们一起走过";
export const APP_DESCRIPTION = "Two halves of a map: the coffee and corners we've found together.";
export const APP_DESCRIPTION_ZH = "地图的两半：我们一起找到的咖啡馆和世界角落。";

// 刚打开地图时，标题完整展开的持续时间（毫秒）。
export const HEADER_EXPAND_ON_LOAD_MS = 2500;
// 鼠标离开标题后，等待多久再收起，避免边缘来回移动时闪烁（毫秒）。
export const HEADER_COLLAPSE_DELAY_MS = 400;
// 标题文字四周额外的鼠标感应范围（像素），不占用地图布局空间。
export const HEADER_HOVER_PADDING_PX = 12;
// 标题字号、高度和透明度的平滑过渡时长（毫秒）；减少动态效果时禁用。
export const HEADER_TRANSITION_MS = 220;
// 触屏点开标题后自动收起的等待时间（毫秒）。
export const HEADER_TOUCH_AUTO_COLLAPSE_MS = 3000;
// 是否显示咖啡名单不完整的提示；改成 true 即可恢复中英文提示。
export const SHOW_COFFEE_LIST_NOTE = false;
