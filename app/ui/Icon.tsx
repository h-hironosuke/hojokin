const PATHS: Record<string, string> = {
  care: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  moving: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  housing_new: "M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5",
  reform: "M14.5 5.5a4 4 0 0 0 4.9 4.9L10 19.8a2 2 0 0 1-2.8-2.8l9.4-9.4a4 4 0 0 0-2.1-2.1z",
  marriage_child: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11a2.5 2.5 0 1 0 0-5M21 19c0-2.5-1.5-4.5-4-5",
  work_study: "M4 5h7a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-5a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h5z",
  medical_life: "M5 5h14v14H5zM12 8v8M8 12h8",
  equipment: "M4 20V10l5 3v-3l5 3V6h6v14z",
  it: "M4 5h16v11H4zM9 20h6M12 16v4",
  employment: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  startup: "M6 21V4M6 5h11l-2 4 2 4H6",
  energy: "M13 3L5 14h6l-1 7 8-11h-6z",
  sales: "M4 19h16M6 16l4-5 3 3 5-7M18 7h-3M18 7v3",
  other_biz: "M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  chat: "M5 5h14v10H10l-5 4z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  pin: "M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  send: "M4 12l16-7-6 16-3-6z",
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.other_biz} />
    </svg>
  );
}
