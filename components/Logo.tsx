export default function Logo({ light = false }: { light?: boolean }) {
  const c = light ? "#F8F5EF" : "#16171A";
  return (
    <div className="flex items-center gap-3" aria-label="GRAVIS">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden>
        <rect x="1" y="1" width="24" height="24" stroke={c} strokeWidth="1.5" />
        <path d="M1 13h12v12" stroke={c} strokeWidth="1.5" />
        <path d="M13 1v12h12" stroke={c} strokeWidth="1.5" opacity=".45" />
      </svg>
      <span className="font-serif text-[22px] font-semibold tracking-[0.22em]" style={{ color: c }}>GRAVIS</span>
    </div>
  );
}
