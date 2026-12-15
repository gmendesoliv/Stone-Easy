export function StoneEasyMark({ size = 32 }: { size?: number }) {
  return (
    <img
      src="/pwa-512x512.png"
      alt="StoneEasy"
      width={size}
      height={size}
      className="shrink-0 rounded-lg object-cover"
    />
  );
}
