// 検索パネルの選択肢（利用目的・業種・公募ステータス）。画面でも使うため、データは読み込まない。

export type Option = { id: string; label: string; rx: RegExp };
export type Group = { label: string; items: Option[] };

/** 利用目的 33項目。補助金の名前と要約に含まれる語で判定する。 */
export const USE_GROUPS: Group[] = [
  {
    label: "事業者・法人向け",
    items: [
      { id: "equipment", label: "設備投資", rx: /設備|機械|機器|ものづくり/ },
      { id: "labor_saving", label: "省力化・生産性向上", rx: /省力|生産性|効率化|自動化|ロボット/ },
      { id: "it", label: "IT導入・DX", rx: /IT|ＩＴ|DX|ＤＸ|デジタル|システム|クラウド|キャッシュレス|AI/ },
      { id: "energy_saving", label: "省エネ・脱炭素", rx: /省エネ|脱炭素|CO2|ＣＯ２|カーボン|LED|高効率|断熱|ZEH|ゼッチ/ },
      { id: "renewable", label: "再エネ・蓄電池", rx: /太陽光|蓄電|再エネ|再生可能|水素|EV|電気自動車|V2H/ },
      { id: "training", label: "人材育成・研修", rx: /研修|人材開発|人材育成|教育訓練|リスキリング|スキルアップ|資格/ },
      { id: "hiring", label: "雇用・採用", rx: /雇用|採用|雇入|雇い入|正社員|トライアル|就職|就業/ },
      { id: "wage", label: "賃上げ・処遇改善", rx: /賃上げ|賃金|処遇改善|最低賃金|業務改善助成/ },
      { id: "workstyle", label: "働き方改革・両立支援", rx: /働き方|労働時間|年休|テレワーク|両立|育児休業|インターバル/ },
      { id: "startup", label: "起業・創業", rx: /創業|起業|開業|スタートアップ/ },
      { id: "succession", label: "事業承継・M&A", rx: /事業承継|M&A|Ｍ＆Ａ|後継者|引継/ },
      { id: "new_business", label: "新規事業・事業転換", rx: /新規事業|新事業|事業転換|第二創業|新分野|事業再構築|新市場/ },
      { id: "sales", label: "販路開拓・広告", rx: /販路|広告|チラシ|ホームページ|EC|展示会|商談|持続化/ },
      { id: "export", label: "海外展開・輸出", rx: /海外|輸出|外国出願|国際/ },
      { id: "tourism", label: "観光・インバウンド", rx: /観光|インバウンド|宿泊|旅館|ホテル/ },
      { id: "rnd", label: "研究開発", rx: /研究開発|技術開発|実証|イノベーション|開発事業/ },
      { id: "town", label: "地域活性・まちづくり", rx: /地域活性|まちづくり|商店街|にぎわい|中心市街地|地域振興/ },
      { id: "store", label: "店舗改装・出店", rx: /店舗|空き店舗|出店|改装|テナント/ },
      { id: "disaster", label: "防災・BCP", rx: /防災|BCP|災害|耐震|復旧|復興|地震/ },
      { id: "agri", label: "農林水産業", rx: /農業|農家|林業|漁業|水産|畜産|農地|就農/ },
      { id: "finance", label: "資金繰り・融資・利子補給", rx: /融資|利子補給|利子|信用保証|資金繰り|貸付/ },
    ],
  },
  {
    label: "個人・家庭向け",
    items: [
      { id: "child", label: "子育て・出産", rx: /子育|出産|妊娠|不妊|保育|児童|こども|子ども|乳幼児|育児/ },
      { id: "marriage", label: "結婚・新生活", rx: /結婚|新婚|新生活/ },
      { id: "medical", label: "医療・健康", rx: /医療費|医療助成|検診|健診|予防接種|ワクチン|がん|難病/ },
      { id: "care", label: "介護・高齢者", rx: /介護|高齢者|補聴器|認知症|要介護/ },
      { id: "disability", label: "障害者支援", rx: /障害|障がい|手帳/ },
      { id: "house", label: "住宅取得・新築", rx: /住宅取得|新築|マイホーム|住宅購入|住まい/ },
      { id: "reform", label: "リフォーム・住宅改修", rx: /リフォーム|改修|リノベ|浄化槽|ブロック塀/ },
      { id: "migration", label: "移住・定住", rx: /移住|定住|UIJ|ＵＩＪ|Uターン|転入|東京圏/ },
      { id: "vacant", label: "空き家活用", rx: /空き家|空家/ },
      { id: "study", label: "教育・奨学金", rx: /奨学|学費|就学|入学|教育訓練給付/ },
      { id: "living", label: "生活支援・給付金", rx: /給付金|生活支援|物価高騰|非課税|家賃|住居確保|手当/ },
      { id: "individual", label: "個人", rx: /$^/ }, // 対象者で判定する
    ],
  },
];
export const USES = USE_GROUPS.flatMap((g) => g.items);

/** 業種 26項目。業種の記載がない補助金は「業種を問わない」とみなし、どの業種でも出す。 */
export const INDUSTRIES: Option[] = [
  { id: "manufacturing", label: "製造業", rx: /製造|ものづくり|工場|加工/ },
  { id: "construction", label: "建設業", rx: /建設|建築業|工務店|土木/ },
  { id: "wholesale", label: "卸売業", rx: /卸売/ },
  { id: "retail", label: "小売業", rx: /小売|商店|物販|販売店/ },
  { id: "restaurant", label: "飲食業", rx: /飲食|食堂|レストラン|料理/ },
  { id: "lodging", label: "宿泊業", rx: /宿泊|旅館|ホテル|民宿/ },
  { id: "transport", label: "運輸業", rx: /運輸|運送|物流|トラック|タクシー|バス事業|鉄道/ },
  { id: "ict", label: "情報通信業", rx: /情報通信|ソフトウェア|IT企業|通信事業/ },
  { id: "medical_welfare", label: "医療・福祉", rx: /医療機関|病院|診療所|福祉施設|社会福祉法人|保育所/ },
  { id: "nursing", label: "介護", rx: /介護事業|介護施設|介護サービス事業|介護職/ },
  { id: "agriculture", label: "農業", rx: /農業|農家|就農|畜産|農業者/ },
  { id: "forestry", label: "林業", rx: /林業|森林|木材/ },
  { id: "fishery", label: "漁業・水産業", rx: /漁業|漁業者|水産|養殖/ },
  { id: "realestate", label: "不動産業", rx: /不動産|賃貸住宅|宅建/ },
  { id: "service", label: "サービス業", rx: /サービス業|対人サービス/ },
  { id: "education", label: "教育・学習支援業", rx: /学校法人|学習塾|教育機関|私立学校/ },
  { id: "energy_biz", label: "電気・ガス・エネルギー", rx: /電気事業|ガス事業|エネルギー事業|発電事業/ },
  { id: "beauty", label: "理容・美容", rx: /理容|美容|理美容/ },
  { id: "tourism_biz", label: "観光業", rx: /観光事業|観光業|旅行業|観光施設/ },
  { id: "culture", label: "文化・芸術・スポーツ", rx: /文化|芸術|スポーツ|イベント/ },
  { id: "food", label: "食品製造・加工", rx: /食品|食料品|HACCP/ },
  { id: "npo", label: "NPO・団体・組合", rx: /NPO|団体|組合|協議会|自治会/ },
  { id: "sole", label: "個人事業主", rx: /個人事業主|フリーランス/ },
  { id: "small", label: "小規模事業者", rx: /小規模/ },
  { id: "sme", label: "中小企業", rx: /中小企業|中堅企業/ },
  { id: "founder", label: "創業予定者", rx: /創業|起業|開業予定/ },
];

export const STATUSES = [
  { id: "upcoming", label: "公募予定" },
  { id: "open", label: "公募中" },
  { id: "standing", label: "常設の制度" },
  { id: "unknown", label: "受付状況不明" },
  { id: "ended", label: "公募終了" },
] as const;
export type Status = (typeof STATUSES)[number]["id"];

export const SORTS = [
  { id: "new", label: "新着" },
  { id: "deadline", label: "締切が近い順" },
  { id: "amount", label: "上限金額が大きい順" },
  { id: "updated", label: "更新順" },
] as const;
export type Sort = (typeof SORTS)[number]["id"];

/** 検索条件。URL の検索パラメータと相互に変換する。 */
export type Query = { q: string; pref: string; city: string; uses: string[]; industries: string[]; statuses: Status[]; min: string; max: string; sort: Sort; page: number; who: "" | "individual" | "business" };

export const DEFAULT_STATUSES: Status[] = ["upcoming", "open", "standing", "unknown"];

export function parseQuery(sp: URLSearchParams | Record<string, string | string[] | undefined>): Query {
  const get = (k: string) => {
    const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const list = (k: string) => get(k).split(",").filter(Boolean);
  const st = list("status").filter((s): s is Status => STATUSES.some((x) => x.id === s));
  const sort = SORTS.some((s) => s.id === get("sort")) ? (get("sort") as Sort) : "new";
  const who = get("who") === "individual" || get("who") === "business" ? (get("who") as Query["who"]) : "";
  return {
    q: get("q").slice(0, 60),
    pref: get("pref"),
    city: get("city"),
    uses: list("use").filter((u) => USES.some((x) => x.id === u)),
    industries: list("industry").filter((u) => INDUSTRIES.some((x) => x.id === u)),
    statuses: st.length ? st : DEFAULT_STATUSES,
    min: /^\d{1,7}$/.test(get("min")) ? get("min") : "",
    max: /^\d{1,7}$/.test(get("max")) ? get("max") : "",
    sort,
    page: Math.max(1, Math.min(500, Number(get("page")) || 1)),
    who,
  };
}

export function toSearch(q: Partial<Query>): string {
  const p = new URLSearchParams();
  if (q.q) p.set("q", q.q);
  if (q.who) p.set("who", q.who);
  if (q.pref) p.set("pref", q.pref);
  if (q.city) p.set("city", q.city);
  if (q.uses?.length) p.set("use", q.uses.join(","));
  if (q.industries?.length) p.set("industry", q.industries.join(","));
  if (q.statuses && q.statuses.join() !== DEFAULT_STATUSES.join()) p.set("status", q.statuses.join(","));
  if (q.min) p.set("min", q.min);
  if (q.max) p.set("max", q.max);
  if (q.sort && q.sort !== "new") p.set("sort", q.sort);
  if (q.page && q.page > 1) p.set("page", String(q.page));
  return p.toString();
}
