/**
 * Subtle warm editorial inline SVG background visuals (financial analytics,
 * data visualizations, and digital twin motifs) using theme CSS variables
 * (--sage & --terra) so every section adapts cleanly in both Light & Dark modes.
 */

export const BG_VISUALS = {
  // Hero: finance line chart with a mirrored dashed "twin" line over a faint grid
  hero: `<svg viewBox="0 0 1180 420" fill="none" aria-hidden="true">
    <defs><pattern id="bg-grid-hero" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" stroke="var(--sage)" stroke-width="0.7" opacity="0.55"/></pattern></defs>
    <rect width="1180" height="420" fill="url(#bg-grid-hero)"/>
    <path d="M40 290 C220 260 360 140 560 175 C740 205 900 105 1140 135" stroke="var(--sage)" stroke-width="2.4"/>
    <path d="M40 130 C220 160 360 280 560 245 C740 215 900 315 1140 285" stroke="var(--terra)" stroke-width="2" stroke-dasharray="6 6"/>
    <circle cx="560" cy="175" r="4.5" fill="var(--sage)"/><circle cx="900" cy="128" r="4.5" fill="var(--terra)"/>
  </svg>`,

  // 1. Overview: real finances reflected as a crisp digital twin ledger
  overview: `<svg viewBox="0 0 1180 340" fill="none" aria-hidden="true">
    <rect x="640" y="36" width="230" height="240" rx="10" stroke="var(--sage)" stroke-width="1.8"/>
    <line x1="664" y1="84" x2="846" y2="84" stroke="var(--sage)" stroke-width="1.4"/>
    <line x1="664" y1="126" x2="820" y2="126" stroke="var(--sage)" stroke-width="1.4"/>
    <line x1="664" y1="168" x2="790" y2="168" stroke="var(--sage)" stroke-width="1.4"/>
    <rect x="900" y="56" width="230" height="240" rx="10" stroke="var(--terra)" stroke-width="1.8" stroke-dasharray="6 5"/>
    <line x1="924" y1="104" x2="1106" y2="104" stroke="var(--terra)" stroke-width="1.4" stroke-dasharray="4 4"/>
    <line x1="924" y1="146" x2="1080" y2="146" stroke="var(--terra)" stroke-width="1.4" stroke-dasharray="4 4"/>
    <line x1="924" y1="188" x2="1050" y2="188" stroke="var(--terra)" stroke-width="1.4" stroke-dasharray="4 4"/>
    <path d="M870 156 L900 156" stroke="var(--sage)" stroke-width="2" stroke-dasharray="3 3"/>
  </svg>`,

  // 2. How It Works: connected flow diagram of the 4 actual pipeline steps
  howItWorks: `<svg viewBox="0 0 1180 280" fill="none" aria-hidden="true">
    <rect x="80" y="100" width="170" height="72" rx="10" stroke="var(--sage)" stroke-width="1.8"/>
    <rect x="350" y="100" width="170" height="72" rx="10" stroke="var(--terra)" stroke-width="1.8"/>
    <rect x="620" y="100" width="170" height="72" rx="10" stroke="var(--sage)" stroke-width="1.8"/>
    <rect x="890" y="100" width="170" height="72" rx="10" stroke="var(--terra)" stroke-width="1.8"/>
    <path d="M250 136 H350 M520 136 H620 M790 136 H890" stroke="var(--sage)" stroke-width="2" stroke-dasharray="5 5"/>
  </svg>`,

  // 3. Data Insights: faint bar and line charts drawn from real data shape
  dataInsights: `<svg viewBox="0 0 1180 340" fill="none" aria-hidden="true">
    <rect x="740" y="190" width="38" height="110" rx="4" stroke="var(--terra)" stroke-width="1.6"/>
    <rect x="796" y="140" width="38" height="160" rx="4" stroke="var(--sage)" stroke-width="1.6"/>
    <rect x="852" y="165" width="38" height="135" rx="4" stroke="var(--terra)" stroke-width="1.6"/>
    <rect x="908" y="110" width="38" height="190" rx="4" stroke="var(--sage)" stroke-width="1.6"/>
    <rect x="964" y="145" width="38" height="155" rx="4" stroke="var(--terra)" stroke-width="1.6"/>
    <path d="M740 165 L815 120 L871 145 L927 88 L983 125 L1080 95" stroke="var(--sage)" stroke-width="2.2"/>
  </svg>`,

  // 4. Predictive Analytics: solid past line extending into a dashed forecast cone
  predictive: `<svg viewBox="0 0 1180 320" fill="none" aria-hidden="true">
    <path d="M80 120 L230 140 L380 160 L530 155 L680 175" stroke="var(--sage)" stroke-width="2.6"/>
    <path d="M680 175 L840 198 L1000 222 L1120 240" stroke="var(--terra)" stroke-width="2.2" stroke-dasharray="7 6"/>
    <path d="M680 175 L1120 175 L1120 295 Z" fill="var(--terra)" opacity="0.22"/>
    <circle cx="680" cy="175" r="5" fill="var(--sage)"/>
  </svg>`,

  // 5. Risk Analysis: soft heatmap grid showing risk indicators
  risk: `<svg viewBox="0 0 1180 300" fill="none" aria-hidden="true">
    <g stroke="var(--sage)" stroke-width="1.2">
      <rect x="760" y="36" width="54" height="54" rx="6" fill="var(--sage)" fill-opacity="0.35"/>
      <rect x="824" y="36" width="54" height="54" rx="6" fill="var(--terra)" fill-opacity="0.18"/>
      <rect x="888" y="36" width="54" height="54" rx="6" fill="var(--sage)" fill-opacity="0.48"/>
      <rect x="952" y="36" width="54" height="54" rx="6" fill="var(--terra)" fill-opacity="0.24"/>
      <rect x="760" y="100" width="54" height="54" rx="6" fill="var(--terra)" fill-opacity="0.28"/>
      <rect x="824" y="100" width="54" height="54" rx="6" fill="var(--sage)" fill-opacity="0.42"/>
      <rect x="888" y="100" width="54" height="54" rx="6" fill="var(--terra)" fill-opacity="0.18"/>
      <rect x="952" y="100" width="54" height="54" rx="6" fill="var(--sage)" fill-opacity="0.32"/>
      <rect x="760" y="164" width="54" height="54" rx="6" fill="var(--sage)" fill-opacity="0.2"/>
      <rect x="824" y="164" width="54" height="54" rx="6" fill="var(--terra)" fill-opacity="0.38"/>
      <rect x="888" y="164" width="54" height="54" rx="6" fill="var(--sage)" fill-opacity="0.26"/>
      <rect x="952" y="164" width="54" height="54" rx="6" fill="var(--terra)" fill-opacity="0.44"/>
    </g>
  </svg>`,

  // 6. Simulation: one path branching into 3 scenario outcomes
  simulation: `<svg viewBox="0 0 1180 320" fill="none" aria-hidden="true">
    <path d="M120 160 H480" stroke="var(--sage)" stroke-width="2.4"/>
    <path d="M480 160 C620 160 700 72 1080 72" stroke="var(--sage)" stroke-width="2.2"/>
    <path d="M480 160 H1080" stroke="var(--terra)" stroke-width="2" stroke-dasharray="6 6"/>
    <path d="M480 160 C620 160 700 248 1080 248" stroke="var(--terra)" stroke-width="2.2" stroke-dasharray="3 5"/>
    <circle cx="480" cy="160" r="5.5" fill="var(--sage)"/>
  </svg>`,

  // 7. Recommendations: editorial dashboard wireframe with highlighted action cards
  recommendations: `<svg viewBox="0 0 1180 300" fill="none" aria-hidden="true">
    <rect x="700" y="30" width="420" height="230" rx="12" stroke="var(--terra)" stroke-width="1.8"/>
    <rect x="724" y="64" width="180" height="72" rx="8" stroke="var(--sage)" stroke-width="2" fill="var(--sage)" fill-opacity="0.18"/>
    <rect x="920" y="64" width="176" height="72" rx="8" stroke="var(--terra)" stroke-width="1.6"/>
    <rect x="724" y="152" width="372" height="82" rx="8" stroke="var(--sage)" stroke-width="1.4" stroke-dasharray="5 5"/>
  </svg>`,

  // 8. Technology: line drawing of the actual system architecture
  technology: `<svg viewBox="0 0 1180 280" fill="none" aria-hidden="true">
    <rect x="640" y="42" width="110" height="48" rx="6" stroke="var(--sage)" stroke-width="1.6"/>
    <rect x="810" y="42" width="120" height="48" rx="6" stroke="var(--terra)" stroke-width="1.6"/>
    <rect x="990" y="42" width="120" height="48" rx="6" stroke="var(--sage)" stroke-width="1.6"/>
    <rect x="810" y="156" width="120" height="48" rx="6" stroke="var(--terra)" stroke-width="1.6"/>
    <path d="M750 66 H810 M930 66 H990 M870 90 V156 M930 180 H1050 V90" stroke="var(--sage)" stroke-width="1.5" stroke-dasharray="4 4"/>
  </svg>`,

  // 9. Results: clean verified metric chart frame
  results: `<svg viewBox="0 0 1180 280" fill="none" aria-hidden="true">
    <path d="M720 210 L820 170 L900 185 L1000 110 L1110 75" stroke="var(--terra)" stroke-width="2.4"/>
    <circle cx="820" cy="170" r="4" fill="var(--sage)"/><circle cx="1000" cy="110" r="4" fill="var(--sage)"/><circle cx="1110" cy="75" r="5" fill="var(--terra)"/>
  </svg>`,
};
