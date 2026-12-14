export default function Logo({ className = "" }) {
  return (
    <img
      src="/logo.png"
      alt="Pax ontmoet Maas en Waal"
      className={`h-14 w-auto ${className}`}
    />
  );
}
