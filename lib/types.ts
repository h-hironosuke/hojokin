export type Audience = "individual" | "business";

export type Program = {
  id: string;
  name: string;
  audience: Audience;
  level: "national" | "prefecture" | "municipality";
  purposes: string[];
  summary: string;
  amountText: string | null;
  caution: string;
  agency: string;
  officialUrl: string;
  window: string;
  verifiedAt: string | null;
  /** 以下は収集データのみ */
  status?: "ended" | "open" | "upcoming" | "unknown";
  /** 受付状況の根拠となる公式の記載 */
  basis?: string | null;
  basisUrl?: string | null;
  /** 公式ページと照合した日（YYYY-MM-DD）。照合していなければ無い */
  checkedAt?: string | null;
  /** 条件によって締切が違う場合 */
  /** 人ごとに決まる申請期限（「購入日の翌日から1年以内に申請」） */
  rollingDeadline?: string | null;
  /** 巡回で読んだページの年度（西暦） */
  fiscalYear?: number | null;
  conditionalDeadlines?: { condition: string; deadline: string }[];
  completionDeadline?: string | null;
  /** 公式リンクが制度のページではなく一覧・トップページ */
  urlGeneric?: boolean;
  source?: "jgrants" | "crawl" | "mhlw";
  prefs?: string[];
  cities?: string[];
  excludeCities?: string[];
  fetchedAt?: string;
  /** 受付終了分の、前回の締切日 */
  lastDeadline?: string | null;
  /** 受付開始日（YYYY-MM-DD） */
  startAt?: string | null;
  /** 検索で集めた日。公式ページとの照合は済んでいない。 */
  collectedAt?: string;
  deadline?: string | null;
  employees?: string | null;
};

export type Offer = { id: string; purposes: string[]; label: string };
export type Municipality = { pref: string; name: string; short: string };
export type Purpose = { id: string; audience: Audience; label: string; icon: string; keywords: string[] };
