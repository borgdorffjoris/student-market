export default function Logo({ size = "md" }) {
  const heights = { sm: "h-10", md: "h-14", lg: "h-20" };
  return (
    <img
      src="/logo.png"
      alt="Pax ontmoet Maas en Waal"
      className={`${heights[size] || heights.md} w-auto`}
    />
  );
}
