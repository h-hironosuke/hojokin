import offersJson from "../data/offers.json" with { type: "json" };
import type { Audience, Offer, Purpose } from "./types.ts";

// 画面でも使う小さな定義だけを置く。補助金のデータ本体（lib/catalog.ts）は画面側に読み込まない。
export const offers = offersJson as Offer[];
export const REGION_QUICK = ["東京都", "大阪府", "神奈川県", "愛知県", "埼玉県", "福岡県", "北海道"];

export const purposes: Purpose[] = [
  { id: "care", audience: "individual", label: "介護", icon: "🧓", keywords: ["介護", "老人ホーム", "介護老人保健施設", "施設入居", "特養", "老健", "デイサービス", "手すり", "バリアフリー", "要介護", "要支援", "親の"] },
  { id: "moving", audience: "individual", label: "引っ越し・移住", icon: "🚚", keywords: ["引っ越", "引越", "転入", "転居", "移住", "家賃", "賃貸", "Uターン", "Iターン"] },
  { id: "housing_new", audience: "individual", label: "新築・購入", icon: "🏠", keywords: ["新築", "マイホーム", "住宅購入", "家を買", "家を建", "建売", "マンション購入", "住宅ローン"] },
  { id: "reform", audience: "individual", label: "リフォーム・省エネ", icon: "🔧", keywords: ["リフォーム", "改修", "断熱", "給湯器", "エコキュート", "エアコン", "太陽光", "蓄電池", "窓", "耐震", "水回り", "水道工事", "電気工事"] },
  { id: "marriage_child", audience: "individual", label: "結婚・子育て", icon: "👶", keywords: ["結婚", "新婚", "出産", "生まれ", "妊娠", "子育て", "育児", "育休", "子ども", "こども", "児童"] },
  { id: "work_study", audience: "individual", label: "仕事・学び", icon: "📚", keywords: ["資格", "学び直し", "リスキリング", "転職", "職業訓練", "受講"] },
  { id: "medical_life", audience: "individual", label: "医療・生活", icon: "🏥", keywords: ["医療費", "入院", "手術", "失業", "離職", "払えない", "収入が減", "生活が苦しい", "生活費"] },
  { id: "equipment", audience: "business", label: "設備投資", icon: "🏭", keywords: ["設備投資", "機械", "設備", "省力化", "ロボット"] },
  { id: "it", audience: "business", label: "IT・DX", icon: "💻", keywords: ["IT", "ＩＴ", "DX", "システム", "ソフト", "会計ソフト", "インボイス", "EC", "予約システム"] },
  { id: "employment", audience: "business", label: "雇用・人材育成", icon: "🤝", keywords: ["雇", "雇用", "採用", "人手不足", "正社員", "研修", "人材", "賃上げ", "最低賃金"] },
  { id: "startup", audience: "business", label: "創業・承継", icon: "🚀", keywords: ["創業", "起業", "開業", "店を出", "出店", "独立", "事業承継", "M&A", "会社設立"] },
  { id: "energy", audience: "business", label: "省エネ", icon: "⚡", keywords: ["省エネ", "空調", "エアコン", "ボイラー", "LED", "脱炭素", "太陽光", "蓄電池"] },
  { id: "sales", audience: "business", label: "販路開拓", icon: "📣", keywords: ["販路", "集客", "広告", "チラシ", "ホームページ", "展示会", "売上"] },
  { id: "other_biz", audience: "business", label: "その他の支援", icon: "🧭", keywords: ["研究開発", "実証", "防災", "まちづくり", "地域振興"] },
];

export const purposeById = (id: string) => purposes.find((p) => p.id === id);
export const purposesFor = (a: Audience) => purposes.filter((p) => p.audience === a);

export const offersFor = (purpose: string) => offers.filter((o) => o.purposes.includes(purpose));
