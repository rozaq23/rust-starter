import { createContext, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';

import { $api } from '@/lib/api';
import { configureClock } from '@/lib/clock';
import { setFavicon, themedFavicon } from '@/lib/favicon';

/** Public settings (Pengaturan Sistem): `GET /api/internal/settings/public`, no login needed. */
interface Settings {
    app_name: string;
    timezone: string;
    date_format: string;
    /** Colour theme preset chosen in Pengaturan > Tampilan. */
    theme: string;
    /** Style preset (shape, lines, type) chosen in Pengaturan > Tampilan. */
    style: string;
    /** Media image chosen in Pengaturan > Umum; `null` = the built-in logo. */
    logo_url: string | null;
    favicon_url: string | null;
    /** `#rrggbb`; `null` keeps the theme colour. */
    primary_color: string | null;
}

/** Shown until the server answers (and if it cannot). Mirrors the backend defaults. */
const DEFAULTS: Settings = {
    app_name: 'Starter Admin',
    timezone: 'Asia/Jakarta',
    date_format: 'dd/MM/yyyy',
    theme: 'tinta',
    style: 'standar',
    logo_url: null,
    favicon_url: null,
    primary_color: null,
};

/** Theme variables that follow the brand colour. */
const BRAND_VARS = ['--primary', '--ring', '--sidebar-primary'];
const BRAND_FOREGROUND_VARS = ['--primary-foreground', '--sidebar-primary-foreground'];

/** White or near-black text, whichever reads better on `hex` (WCAG relative luminance). */
function readableOn(hex: string): string {
    const channel = (i: number) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
    return luminance > 0.4 ? 'oklch(0.2 0 0)' : 'oklch(1 0 0)';
}

function applyBrand(settings: Settings) {
    const root = document.documentElement.style;
    for (const name of [...BRAND_VARS, ...BRAND_FOREGROUND_VARS]) root.removeProperty(name);
    if (settings.primary_color) {
        const foreground = readableOn(settings.primary_color);
        for (const name of BRAND_VARS) root.setProperty(name, settings.primary_color);
        for (const name of BRAND_FOREGROUND_VARS) root.setProperty(name, foreground);
    }
}

interface SettingsContextType {
    settings: Settings;
    isLoading: boolean;
    error: Error | null;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider = ({ children }: { children: ReactNode }) => {
    const query = $api.useQuery('get', '/api/internal/settings/public', {}, { staleTime: 60_000 });

    const settings = useMemo<Settings>(
        () =>
            query.data
                ? {
                      app_name: query.data.appName,
                      timezone: query.data.timezone,
                      date_format: query.data.dateFormat,
                      theme: query.data.theme,
                      style: query.data.style,
                      logo_url: query.data.logoUrl,
                      favicon_url: query.data.faviconUrl,
                      primary_color: query.data.primaryColor,
                  }
                : DEFAULTS,
        [query.data],
    );

    useEffect(() => {
        document.title = settings.app_name;
        configureClock({ timeZone: settings.timezone, dateFormat: settings.date_format });
        applyBrand(settings);
    }, [settings]);

    // The tab icon: the chosen favicon, else the logo, else the Leaf drawn in the current
    // theme, redrawn whenever the colour theme, style, dark mode or brand colour changes.
    useEffect(() => {
        const chosen = settings.favicon_url ?? settings.logo_url;
        if (chosen) {
            setFavicon(chosen);
            return;
        }
        const draw = () => setFavicon(themedFavicon());
        draw();
        const observer = new MutationObserver(draw);
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'style', 'data-theme', 'data-style'],
        });
        return () => observer.disconnect();
    }, [settings]);

    const value = useMemo(
        () => ({ settings, isLoading: query.isLoading, error: query.error }),
        [settings, query.isLoading, query.error],
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
};
