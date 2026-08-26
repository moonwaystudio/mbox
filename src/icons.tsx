export type MediaIconName = "image" | "clock" | "trash" | "folder" | "upload" | "search" | "edit" | "x" | "check" | "align-left" | "align-center" | "align-right";

export function MediaIcon({ name, className }: { name: MediaIconName; className?: string }) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };

  switch (name) {
    case "image": return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m4 17 4.5-4 3.5 3 3-2.5 5 4.5" /></svg>;
    case "clock": return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "trash": return <svg {...common}><path d="M4 7h16M9 3h6l1 4H8l1-4ZM7 7l1 14h8l1-14M10 11v6M14 11v6" /></svg>;
    case "folder": return <svg {...common}><path d="M3 6.5h7l2 2h9v10.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6.5Z" /></svg>;
    case "upload": return <svg {...common}><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>;
    case "search": return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m16 16 5 5" /></svg>;
    case "edit": return <svg {...common}><path d="M4 20h4l11-11-4-4L4 16v4ZM13.5 6.5l4 4M4 20h16" /></svg>;
    case "x": return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
    case "check": return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    case "align-left": return <svg {...common}><path d="M4 6h16M4 10h11M4 14h16M4 18h9" /></svg>;
    case "align-center": return <svg {...common}><path d="M4 6h16M7 10h10M4 14h16M8 18h8" /></svg>;
    case "align-right": return <svg {...common}><path d="M4 6h16M9 10h11M4 14h16M11 18h9" /></svg>;
  }
}
