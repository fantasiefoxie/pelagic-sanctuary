declare module 'canvas-confetti' {
  interface ConfettiOptions {
    particleCount?: number;
    spread?: number;
    startVelocity?: number;
    gravity?: number;
    scalar?: number;
    ticks?: number;
    origin?: { x?: number; y?: number };
    colors?: string[];
    disableForReducedMotion?: boolean;
  }
  const confetti: (options?: ConfettiOptions) => Promise<void>;
  export default confetti;
}
