import { useState, useCallback } from 'react';
import { Menu, X } from 'lucide-react';
import { SEO } from '@/components/seo';

/**
 * Hero backdrops are rendered entirely with CSS gradients and an inline,
 * hand-authored SVG. No third-party images, videos, or fonts are fetched at
 * runtime — see LICENSES.md at the repository root.
 */
type HeroScene = {
  id: string;
  label: string;
  /** Tailwind gradient stops for the base sky. */
  base: string;
  /** Radial glow colours layered above the base. */
  glowWarm: string;
  glowCool: string;
  /** Text/foreground colour set to use while this scene is active. */
  tone: 'light' | 'dark';
};

const scenes: HeroScene[] = [
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    base: 'linear-gradient(180deg, #f6c98a 0%, #e59a6b 38%, #b05d63 70%, #3a2240 100%)',
    glowWarm: 'rgba(255, 214, 158, 0.85)',
    glowCool: 'rgba(122, 64, 96, 0.55)',
    tone: 'light',
  },
  {
    id: 'still-water',
    label: 'Still Water',
    base: 'linear-gradient(180deg, #bfe6f0 0%, #6aa8c6 42%, #2f6485 72%, #0d2233 100%)',
    glowWarm: 'rgba(210, 246, 255, 0.75)',
    glowCool: 'rgba(20, 70, 100, 0.6)',
    tone: 'light',
  },
  {
    id: 'deep-woods',
    label: 'Deep Woods',
    base: 'linear-gradient(180deg, #e6efdd 0%, #c9dbc0 40%, #9fb894 72%, #5d7a58 100%)',
    glowWarm: 'rgba(255, 255, 240, 0.9)',
    glowCool: 'rgba(74, 104, 70, 0.45)',
    tone: 'dark',
  },
  {
    id: 'quiet-dawn',
    label: 'Quiet Dawn',
    base: 'linear-gradient(180deg, #f7d7e2 0%, #d3b9e7 38%, #8f7bc4 70%, #2b2444 100%)',
    glowWarm: 'rgba(255, 226, 236, 0.8)',
    glowCool: 'rgba(70, 52, 120, 0.6)',
    tone: 'light',
  },
];

const navLinks = ['How It Works', 'Features', 'Pricing', 'Community'];

function HeroBackdrop({ scene }: { scene: HeroScene }) {
  return (
    <div
      className="absolute inset-0 h-full w-full"
      style={{ background: scene.base }}
      aria-hidden="true"
    >
      {/* Soft ambient glows */}
      <div
        className="absolute -left-1/4 top-[-20%] h-[70vh] w-[70vw] rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${scene.glowWarm} 0%, transparent 70%)` }}
      />
      <div
        className="absolute -right-1/4 bottom-[-25%] h-[80vh] w-[80vw] rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${scene.glowCool} 0%, transparent 70%)` }}
      />

      {/* Hand-authored horizon and contour lines */}
      <svg
        className="animate-train-bob absolute inset-0 h-full w-full opacity-70 mix-blend-soft-light"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <path
          d="M0 620 C 220 540, 420 700, 720 620 S 1220 500, 1440 600 L1440 900 L0 900 Z"
          fill="rgba(255,255,255,0.10)"
        />
        <path
          d="M0 700 C 260 640, 480 780, 760 700 S 1240 620, 1440 700 L1440 900 L0 900 Z"
          fill="rgba(255,255,255,0.08)"
        />
        {Array.from({ length: 7 }).map((_, i) => (
          <ellipse
            key={i}
            cx={240 + i * 190}
            cy={640 - (i % 3) * 90}
            rx={280}
            ry={90}
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1"
          />
        ))}
      </svg>

      {/* Subtle vignette for text legibility */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_35%,rgba(0,0,0,0.35)_100%)]" />
    </div>
  );
}

export default function LandingPage() {
  const [activeScene, setActiveScene] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSceneSwitch = useCallback(
    (index: number) => {
      if (index === activeScene || isTransitioning) return;
      setIsTransitioning(true);
      setActiveScene(index);
      setTimeout(() => setIsTransitioning(false), 1000);
    },
    [activeScene, isTransitioning],
  );

  const isDarkMode = scenes[activeScene].tone === 'dark';

  const heroTextClass = isDarkMode ? 'text-[#182C41]' : 'text-white';
  const heroSubTextClass = isDarkMode ? 'text-[#182C41]/80' : 'text-white/80';
  const heroMutedTextClass = isDarkMode ? 'text-[#182C41]/50' : 'text-white/50';
  const heroHoverTextClass = isDarkMode ? 'hover:text-[#182C41]/80' : 'hover:text-white/80';
  const heroActiveBorder = isDarkMode ? 'border-[#182C41]' : 'border-white';
  const inputTextClass = isDarkMode ? 'text-[#182C41]' : 'text-white';
  const inputPlaceholderClass = isDarkMode ? 'placeholder-[#182C41]/50' : 'placeholder-white/50';

  return (
    <>
      <SEO />
      <section className="relative h-screen w-full overflow-hidden bg-black">
        {/* Scene Layer */}
        <div className="absolute inset-0 z-0">
          {scenes.map((scene, index) => (
            <div
              key={scene.id}
              className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                index === activeScene ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <HeroBackdrop scene={scene} />
            </div>
          ))}
        </div>

        {/* Content Layer */}
        <div className="relative z-[2] flex h-full flex-col px-4 sm:px-6 lg:px-8">
          {/* Navigation */}
          <nav className="flex items-center justify-between py-6">
            {/* Logo */}
            <div
              className="text-xl italic text-white sm:text-2xl"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Lumora
            </div>

            {/* Desktop Nav */}
            <div className="hidden items-center md:flex">
              <div className="liquid-glass flex items-center gap-1 rounded-full px-2 py-2">
                {navLinks.map((link) => (
                  <a
                    key={link}
                    href="#"
                    className="rounded-full px-4 py-2 text-sm text-white/90 transition-colors hover:text-white"
                    style={{ fontFamily: 'system-ui, sans-serif' }}
                  >
                    {link}
                  </a>
                ))}
                <button
                  className="rounded-full bg-white px-5 py-2 text-sm text-black transition-colors hover:bg-white/90"
                  style={{ fontFamily: 'system-ui, sans-serif' }}
                >
                  Get Started
                </button>
              </div>
            </div>

            {/* Mobile Hamburger */}
            <button
              className="liquid-glass relative flex h-10 w-10 items-center justify-center rounded-lg md:hidden"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
            >
              <span
                className={`absolute transition-all duration-300 ease-in-out ${
                  mobileMenuOpen ? 'rotate-90 scale-75 opacity-0' : 'rotate-0 scale-100 opacity-100'
                }`}
              >
                <Menu className="h-5 w-5 text-white" />
              </span>
              <span
                className={`absolute transition-all duration-300 ease-in-out ${
                  mobileMenuOpen
                    ? 'rotate-0 scale-100 opacity-100'
                    : '-rotate-90 scale-75 opacity-0'
                }`}
              >
                <X className="h-5 w-5 text-white" />
              </span>
            </button>
          </nav>

          {/* Mobile Menu Overlay */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 md:hidden">
              <div
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-8">
                {navLinks.map((link, i) => (
                  <a
                    key={link}
                    href="#"
                    className="animate-menu-slide-up text-3xl text-white"
                    style={{
                      fontFamily: 'system-ui, sans-serif',
                      animationDelay: `${(i + 2) * 50}ms`,
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileMenuOpen(false);
                    }}
                  >
                    {link}
                  </a>
                ))}
                <button
                  className="animate-menu-scale-in rounded-full bg-white px-8 py-3 text-lg text-black"
                  style={{
                    fontFamily: 'system-ui, sans-serif',
                    animationDelay: '300ms',
                  }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Get Started
                </button>
              </div>
            </div>
          )}

          {/* Hero Content */}
          <div className="-mt-16 flex flex-1 flex-col items-center justify-center text-center">
            {/* Badge */}
            <div
              className={`liquid-glass mb-6 rounded-full px-5 py-2.5 transition-colors duration-700 ${heroTextClass}`}
              style={{ fontFamily: 'system-ui, sans-serif' }}
            >
              <span className="text-sm sm:text-base">
                Over 10,000 minds already finding their clarity
              </span>
            </div>

            {/* Heading */}
            <h1
              className={`mb-6 max-w-4xl text-4xl font-normal leading-[1.1] transition-colors duration-700 sm:text-5xl md:text-7xl lg:text-[5.5rem] ${heroTextClass}`}
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Clarity in an Endlessly
              <br />
              Noisy Universe
            </h1>

            {/* Subtext */}
            <p
              className={`mb-8 max-w-xl text-sm leading-relaxed transition-colors duration-700 sm:text-base ${heroSubTextClass}`}
              style={{ fontFamily: 'system-ui, sans-serif' }}
            >
              Rise above the chaos of pings, infinite scrolling, and relentless demands. Discover
              how to protect your presence and create with intention.
            </p>

            {/* Email Input */}
            <div className="liquid-glass mb-8 flex w-full max-w-[320px] items-center rounded-full p-1.5 sm:max-w-sm">
              <input
                type="email"
                placeholder="Your Best Email"
                className={`flex-1 bg-transparent ${inputTextClass} ${inputPlaceholderClass} px-4 py-2 text-sm outline-none`}
                style={{ fontFamily: 'system-ui, sans-serif' }}
              />
              <button
                className="whitespace-nowrap rounded-full bg-white px-5 py-2.5 text-sm text-black transition-colors hover:bg-white/90"
                style={{ fontFamily: 'system-ui, sans-serif' }}
              >
                Get Early Access
              </button>
            </div>

            {/* Scene Switcher */}
            <div className="flex items-center gap-2 sm:gap-4">
              {scenes.map((scene, index) => (
                <button
                  key={scene.id}
                  onClick={() => handleSceneSwitch(index)}
                  className={`border-b-2 pb-1 text-sm transition-all duration-300 sm:text-base ${
                    index === activeScene
                      ? `${heroTextClass} ${heroActiveBorder} opacity-100`
                      : `${heroMutedTextClass} border-transparent ${heroHoverTextClass}`
                  }`}
                  style={{ fontFamily: 'system-ui, sans-serif' }}
                  disabled={isTransitioning}
                >
                  {scene.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Stats */}
          <div
            className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pb-6 text-xs text-white/70 sm:text-sm"
            style={{ fontFamily: 'system-ui, sans-serif' }}
          >
            <span>60+ Deep Sessions</span>
            <span className="hidden sm:inline">|</span>
            <span>12,000+ Creators</span>
            <span className="hidden sm:inline">|</span>
            <span>4.8 User Satisfaction</span>
            <span className="hidden sm:inline">|</span>
            <span>Intentional-First Design</span>
          </div>
        </div>
      </section>
    </>
  );
}
