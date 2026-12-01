// Full-screen loading shown while the app shell (Clerk, header) boots. Pure CSS, no client JS,
// so it paints with the first HTML. Animations live in globals.css (.app-loading-*).
const LETTERS = ["a", "v", "i", "a", "!"];

export function AppLoading() {
  return (
    <div role="status" aria-live="polite" className="app-loading fixed inset-0 z-50 flex flex-col items-center justify-center gap-6">
      <div aria-hidden className="flex items-end font-logo text-8xl leading-none text-[#ff3939] drop-shadow-md sm:text-9xl">
        {LETTERS.map((letter, index) => (
          <span key={index} className="app-loading-letter" style={{ animationDelay: `${index * 0.1}s` }}>
            {letter}
          </span>
        ))}
      </div>
      <p className="flex items-center gap-2 rounded-full bg-background/85 px-4 py-2 text-sm font-medium text-foreground shadow-sm backdrop-blur">
        <span aria-hidden className="flex gap-1">
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="app-loading-dot size-1.5 rounded-full bg-primary" style={{ animationDelay: `${dot * 0.15}s` }} />
          ))}
        </span>
        Preparando tudo…
      </p>
    </div>
  );
}
