import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { APP_NAME, APP_TAGLINE, APP_TAGLINE_ZH } from "@/lib/brand";

export type Lang = "en" | "zh";

const en = {
  appName: APP_NAME,
  tagline: APP_TAGLINE,
  coffee: "Coffee",
  travel: "Travel",
  add: "Add",
  addCity: "Add a city",
  addCafe: "Add a café",
  searchCity: "Search for a city…",
  searching: "Searching…",
  noResults: "No cities found",
  searchFailed: "City search isn't answering right now. Try again in a moment.",
  cityEnglishHint: "Try the English city name, such as Shanghai or Beijing.",
  typeToSearch: "Type at least 2 letters",
  alreadyOnMap: "Already on your map",
  cafeName: "Café name",
  cafeNamePlaceholder: "e.g. Blue Bottle Hayes Valley",
  address: "Address (optional)",
  kindBlueBottle: "Blue Bottle",
  kindOther: "Other café",
  save: "Save",
  cancel: "Cancel",
  placingHint: "Tap or long-press the map to drop the café",
  longPressTip: "Tip: long-press anywhere on the map to add a café",
  iveBeen: "I've been",
  theyveBeen: "has been",
  notYet: "not yet",
  date: "First visited",
  partnerFirstVisited: "Partner first visited: {date}",
  note: "Note",
  notePlaceholder: "A little memory…",
  openInGoogleMaps: "Open in Google Maps",
  remove: "Remove from map",
  removeConfirm: "Remove this place from your map?",
  waitingPartner: "Waiting for your person",
  blueBottle: "Blue Bottle",
  supplementBlueBottle: "Add a Blue Bottle store",
  storeListHint: "List may be incomplete · additions welcome",
  storeUnverified: "Unverified · may have closed",
  hideClosedStore: "This store has closed — hide",
  hideStore: "Hide on our map",
  hideStoreConfirm: "Hide this store on your shared map only?",
  storeAddress: "Store address",
  latitude: "Latitude",
  longitude: "Longitude",
  otherCafes: "Other cafés",
  cafeCheckIns: "Café check-ins",
  cities: "Cities",
  countries: "countries",
  inviteCode: "Invite code",
  inviteHint: "Share this code so your person can join",
  copied: "Copied!",
  copy: "Copy",
  yourLetter: "Your letter",
  language: "Language",
  languageSaveFailed: "Language saved on this device, but not to your account. Try again.",
  signOut: "Sign out",
  signInTitle: "Welcome back, traveler",
  signInBody: "Enter your email and we'll send you a magic link.",
  email: "Email",
  sendLink: "Send magic link",
  sending: "Sending…",
  checkInbox: "Check your inbox",
  checkInboxBody: "We sent a sign-in link to {email}. Open it on this device.",
  useAnotherEmail: "Use another email",
  startTitle: "Start your shared map",
  startBody: "Create a map for two, or join the one your person already made.",
  createMap: "Create our map",
  joinMap: "Join with a code",
  pickLetter: "Your one-letter name",
  codePlaceholder: "6-letter code",
  create: "Create",
  join: "Join",
  errInvalidCode: "That code doesn't match any map.",
  errMapFull: "That map already has two people.",
  errLetterTaken: "Your person already uses that letter. Pick another.",
  errInvalidLetter: "Use a single letter from A to Z.",
  errGeneric: "Something went wrong. Please try again.",
  loadFailed: "The map didn't load",
  retry: "Try again",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetUsView: "Center the United States",
  findingCity: "Looking for the nearest city…",
  noNearbyCity: "No city found here. Zoom in or use search.",
  regionSearchPlaceholder: "Search cities in {name}",
  regionCities: "Cities here",
  regionCitiesLoading: "Reading city names from the map…",
  regionCitiesEmpty: "No city names on the map here yet. Use the search above.",
  close: "Close",
  demoMode: "Demo mode",
  demoHint: "Sample check-ins · nothing is saved",
  demoReadOnly: "Demo mode: changes are not saved.",
  visitedCancel: "Visited · tap to undo",
  undoVisitConfirm: "Undo this check-in?",
  undoVisitHint: "The date and note for this place will be cleared too.",
  undoVisitYes: "Undo check-in",
  undoVisitKeep: "Keep",
  saving: "Saving…",
  liftCountries: "Lift the selected region in 3D",
  searchCafe: "Search for a café…",
  placesNoResults: "Nothing found. Try a different keyword.",
  placesNoCities: "Only cities and provinces can be added here. Try a city name, like Kyoto.",
  placesNoCafes: "No coffee shops found. For a new place, drop a pin on the map instead.",
  notACafe: "This isn't a coffee shop, so it can't be added here.",
  placesFailed: "Search is unavailable. Try again or add manually.",
  placesRateLimited: "Searching too fast. Please wait a moment.",
  manualAdd: "Add manually",
  searchInstead: "Back to search",
  cityName: "City name",
  countryLabel: "Country",
  enrichFailed: "Names couldn't be completed. Your existing details are kept.",
  completeCityNames: "Complete city names",
  backfillWorking: "Completing city names…",
  backfillProgress: "{success} completed · {processed} checked · {remaining} remaining",
  backfillNone: "All city names are complete.",
  backfillPartial: "Some names couldn't be completed. You can retry later.",
  googleAttribution: "Google Maps",
};

type Key = keyof typeof en;

const zh: Record<Key, string> = {
  appName: APP_NAME,
  tagline: APP_TAGLINE_ZH,
  coffee: "咖啡",
  travel: "旅行",
  add: "添加",
  addCity: "添加城市",
  addCafe: "添加咖啡店",
  searchCity: "搜索城市…",
  searching: "搜索中…",
  noResults: "没有找到城市",
  searchFailed: "城市搜索暂时没有响应，请稍后再试。",
  cityEnglishHint: "可试试城市英文名，例如 Shanghai 或 Beijing。",
  typeToSearch: "至少输入 2 个字符",
  alreadyOnMap: "已经在地图上了",
  cafeName: "店名",
  cafeNamePlaceholder: "例如 Blue Bottle Hayes Valley",
  address: "地址（选填）",
  kindBlueBottle: "Blue Bottle",
  kindOther: "其他咖啡店",
  save: "保存",
  cancel: "取消",
  placingHint: "在地图上点击或长按来放置咖啡店",
  longPressTip: "小提示：在地图上任意位置长按即可添加咖啡店",
  iveBeen: "我去过",
  theyveBeen: "去过",
  notYet: "还没去",
  date: "第一次去的时间",
  partnerFirstVisited: "对方第一次去：{date}",
  note: "备注",
  notePlaceholder: "写一点小回忆…",
  openInGoogleMaps: "在 Google 地图打开",
  remove: "从地图移除",
  removeConfirm: "要把这个地点从地图上移除吗？",
  waitingPartner: "等 TA 加入",
  blueBottle: "Blue Bottle",
  supplementBlueBottle: "补充 Blue Bottle 门店",
  storeListHint: "名单未必完整，可补充",
  storeUnverified: "待核实，可能已关店",
  hideClosedStore: "这家已关店，隐藏",
  hideStore: "在我们的地图隐藏",
  hideStoreConfirm: "只在你们这张地图隐藏这家门店？",
  storeAddress: "门店地址",
  latitude: "纬度",
  longitude: "经度",
  otherCafes: "其他咖啡店",
  cafeCheckIns: "咖啡店打卡",
  cities: "城市",
  countries: "个国家",
  inviteCode: "邀请码",
  inviteHint: "把邀请码发给 TA，就能加入这张地图",
  copied: "已复制！",
  copy: "复制",
  yourLetter: "你的字母",
  language: "语言",
  languageSaveFailed: "语言已保存到这台设备，但未保存到账户，请重试。",
  signOut: "退出登录",
  signInTitle: "欢迎回来",
  signInBody: "输入邮箱，我们会发给你一个登录链接。",
  email: "邮箱",
  sendLink: "发送登录链接",
  sending: "发送中…",
  checkInbox: "去邮箱看看",
  checkInboxBody: "登录链接已发送到 {email}，请在这台设备上打开。",
  useAnotherEmail: "换一个邮箱",
  startTitle: "开始你们的地图",
  startBody: "创建一张两个人的地图，或者加入 TA 已经创建的那张。",
  createMap: "创建我们的地图",
  joinMap: "输入邀请码加入",
  pickLetter: "你的单字母代号",
  codePlaceholder: "6 位邀请码",
  create: "创建",
  join: "加入",
  errInvalidCode: "没有找到这个邀请码对应的地图。",
  errMapFull: "这张地图已经有两个人了。",
  errLetterTaken: "TA 已经用了这个字母，换一个吧。",
  errInvalidLetter: "请输入 A 到 Z 的单个字母。",
  errGeneric: "出了点问题，请再试一次。",
  loadFailed: "地图没有加载出来",
  retry: "重试",
  zoomIn: "放大地图",
  zoomOut: "缩小地图",
  resetUsView: "回到美国全景",
  findingCity: "正在寻找最近的城市…",
  noNearbyCity: "这里没找到城市，试试放大或用搜索",
  regionSearchPlaceholder: "在 {name} 内搜索城市",
  regionCities: "区域内的城市",
  regionCitiesLoading: "正在读取地图上的城市名…",
  regionCitiesEmpty: "地图上暂时没有这里的城市名，请用上面的搜索。",
  close: "关闭",
  demoMode: "演示模式",
  demoHint: "虚拟打卡数据 · 不会保存",
  demoReadOnly: "演示模式：改动不会保存。",
  visitedCancel: "已打卡 · 点击取消",
  undoVisitConfirm: "确定要取消这次打卡吗？",
  undoVisitHint: "这个地点的日期和备注也会一起清除。",
  undoVisitYes: "取消打卡",
  undoVisitKeep: "保留",
  saving: "保存中…",
  liftCountries: "立体浮起",
  searchCafe: "搜索咖啡店…",
  placesNoResults: "没找到，换个关键词试试",
  placesNoCities: "这里只能添加城市或省州。试试输入城市名，比如 Kyoto。",
  placesNoCafes: "没有找到咖啡店。如果是新开的店，可以在地图上手动放置。",
  notACafe: "这不是咖啡店，不能添加到这里。",
  placesFailed: "搜索暂时不可用，请重试或手动添加。",
  placesRateLimited: "搜得太快了，稍等一下",
  manualAdd: "手动添加",
  searchInstead: "返回搜索",
  cityName: "城市名",
  countryLabel: "国家",
  enrichFailed: "暂时无法补全名称，已保留原有信息。",
  completeCityNames: "补全城市名称",
  backfillWorking: "正在补全城市名称…",
  backfillProgress: "成功 {success} 个 · 已检查 {processed} 个 · 剩余 {remaining} 个",
  backfillNone: "所有城市名称已完整。",
  backfillPartial: "部分名称暂时无法补全，可稍后重试。",
  googleAttribution: "Google Maps",
};

const dictionaries: Record<Lang, Record<Key, string>> = { en, zh };
const STORAGE_KEY = "our-map-lang";

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  languageSaving: boolean;
  languageError: boolean;
  t: (key: Key, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // English on the server and first client render; the saved choice applies after hydration.
  const [lang, setLangState] = useState<Lang>("en");
  const [languageSaving, setLanguageSaving] = useState(false);
  const [languageError, setLanguageError] = useState(false);
  const userRef = useRef<string | null>(null);
  const langRef = useRef<Lang>("en");
  const saveQueue = useRef(Promise.resolve());

  const persist = useCallback((next: Lang, userId: string) => {
    setLanguageSaving(true);
    setLanguageError(false);
    saveQueue.current = saveQueue.current.then(async () => {
      if (userRef.current !== userId) return;
      const { error } = await supabase.auth.updateUser({ data: { language: next } });
      if (userRef.current === userId) {
        setLanguageError(Boolean(error));
        setLanguageSaving(false);
      }
    }).catch(() => {
      setLanguageError(true);
      setLanguageSaving(false);
    });
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "zh" || saved === "en") {
      langRef.current = saved;
      setLangState(saved);
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const applyUser = (user: User | null) => {
      if (!active || userRef.current === user?.id) return;
      userRef.current = user?.id ?? null;
      setLanguageError(false);
      setLanguageSaving(false);
      if (!user) return;
      const preference: unknown = user.user_metadata?.["language"];
      if (preference === "en" || preference === "zh") {
        langRef.current = preference;
        setLangState(preference);
        window.localStorage.setItem(STORAGE_KEY, preference);
      } else {
        // Never await an auth API from inside onAuthStateChange.
        timer = setTimeout(() => persist(langRef.current, user.id), 0);
      }
    };
    void supabase.auth.getSession().then(({ data }) => applyUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "SIGNED_OUT") {
        applyUser(session?.user ?? null);
      }
    });
    return () => { active = false; clearTimeout(timer); data.subscription.unsubscribe(); };
  }, [persist]);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    langRef.current = next;
    setLangState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    if (userRef.current) persist(next, userRef.current);
  }, [persist]);

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      languageSaving,
      languageError,
      t: (key, vars) => {
        let text = dictionaries[lang][key];
        if (vars) {
          for (const [name, v] of Object.entries(vars)) text = text.replace(`{${name}}`, String(v));
        }
        return text;
      },
    }),
    [lang, setLang, languageSaving, languageError],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

export type { Key as I18nKey };
