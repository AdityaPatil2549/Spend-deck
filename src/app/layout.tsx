import type { Metadata, Viewport } from 'next';
import { Nunito, Inter, Outfit, Work_Sans, Comfortaa, Merriweather, Fraunces, JetBrains_Mono, Orbitron, DM_Sans, Cinzel, Space_Grotesk, Syne, Rubik, Bungee, Manrope, Anton } from 'next/font/google';
import { ThemeProvider } from "@/components/ThemeProvider";
import './globals.css';
import { GlobalProviders } from '@/components/layout/GlobalProviders';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito', display: 'swap', preload: false });

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });

const workSans = Work_Sans({ subsets: ['latin'], variable: '--font-work-sans', display: 'swap' });
const comfortaa = Comfortaa({ subsets: ['latin'], variable: '--font-comfortaa', display: 'swap', preload: false });

const merriweather = Merriweather({ weight: ['300', '400', '700', '900'], subsets: ['latin'], variable: '--font-merriweather', display: 'swap', preload: false });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' });

const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono', display: 'swap' });
const orbitron = Orbitron({ subsets: ['latin'], variable: '--font-orbitron', display: 'swap', preload: false });

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap' });
const cinzel = Cinzel({ subsets: ['latin'], variable: '--font-cinzel', display: 'swap', preload: false });

const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk', display: 'swap' });
const syne = Syne({ subsets: ['latin'], variable: '--font-syne', display: 'swap', preload: false });

const rubik = Rubik({ subsets: ['latin'], variable: '--font-rubik', display: 'swap', preload: false });
const bungee = Bungee({ weight: '400', subsets: ['latin'], variable: '--font-bungee', display: 'swap', preload: false });

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap', preload: false });
const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-anton', display: 'swap', preload: false });

export const metadata: Metadata = {
  title: {
    default: 'SpendDeck — Personal Expense Tracker',
    template: '%s | SpendDeck',
  },
  description:
    'Track your daily spends in 3 seconds. See your remaining budget headroom instantly. No bank linking required.',
  keywords: ['expense tracker', 'personal treasury', 'upi expense tracker', 'budget pace', 'pwa', 'offline app'],
  authors: [{ name: 'SpendDeck' }],
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-light.png', media: '(prefers-color-scheme: light)', type: 'image/png', sizes: '96x96' },
      { url: '/icon-dark.png', media: '(prefers-color-scheme: dark)', type: 'image/png', sizes: '96x96' },
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-96x96.png', type: 'image/png', sizes: '96x96' },
      { url: '/web-app-manifest-192x192.png', type: 'image/png', sizes: '192x192' },
      { url: '/web-app-manifest-512x512.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SpendDeck',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f0e4' },
    { media: '(prefers-color-scheme: dark)', color: '#121d18' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${nunito.variable} ${inter.variable} ${outfit.variable} ${workSans.variable} ${comfortaa.variable} ${merriweather.variable} ${fraunces.variable} ${jetbrainsMono.variable} ${orbitron.variable} ${dmSans.variable} ${cinzel.variable} ${spaceGrotesk.variable} ${syne.variable} ${rubik.variable} ${bungee.variable} ${manrope.variable} ${anton.variable}`}>
      <body className="font-sans antialiased">
        <ThemeProvider 
          attribute="class" 
          defaultTheme="riviera-maritime" 
          enableSystem={false}
          themes={[
            'light', 
            'dark', 
            'midnight',
            'savile-rebel',
            'dune-terminal',
            'cyber-velocity',
            'riviera-maritime',
            'bio-alchemical',
            'matcha', 
            'sakura', 
            'solaris', 
            'aurora', 
            'ocean', 
            'forest', 
            'cyberpunk', 
            'arctic', 
            'oled-pro', 
            'neon-sunset', 
            'graphite'
          ]}
        >
          <GlobalProviders>
            {children}
          </GlobalProviders>
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
