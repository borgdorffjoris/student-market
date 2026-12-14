export default function Logo({ className = "" }) {
  return (
    <div
      className={`font-display font-extrabold uppercase leading-[0.85] tracking-tight ${className}`}
      aria-label="Pax ontmoet Maas en Waal"
    >
      <div className="flex gap-[0.25em]">
        <span className="text-magenta">Pax</span>
        <span className="text-leaf">Ontmoet</span>
      </div>
      <div className="flex items-baseline gap-[0.12em]">
        <span className="text-brass">Maas</span>
        <span className="text-forest">&amp;</span>
        <span className="text-azure">Waal</span>
      </div>
    </div>
  );
}
