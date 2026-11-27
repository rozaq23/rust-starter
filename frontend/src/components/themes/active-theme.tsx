import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { useSettings } from '@/contexts/settings-context';

import { DEFAULT_STYLE, DEFAULT_THEME, STYLES, THEMES } from './theme.config';

const VALID_THEMES = new Set(THEMES.map((t) => t.value));
const VALID_STYLES = new Set(STYLES.map((s) => s.value));

/** The last preset seen, so the first paint before the settings load is already right. */
function readCookie(name: string, valid: Set<string>, fallback: string): string {
    if (typeof window === 'undefined') return fallback;
    const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
    // Ignore an old cookie pointing at a preset that has since been removed.
    return match && valid.has(match[2]) ? match[2] : fallback;
}

function writeCookie(name: string, value: string) {
    document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax; ${window.location.protocol === 'https:' ? 'Secure;' : ''}`;
}

/** Keeps `<html data-{attr}>` and its cookie on `value`; returns a setter (for previews). */
function usePreset(attr: 'theme' | 'style', saved: string, ready: boolean, valid: Set<string>, fallback: string) {
    const cookie = `active_${attr}`;
    const [value, setValue] = useState(() => readCookie(cookie, valid, fallback));

    useEffect(() => {
        if (document.documentElement.dataset[attr] === value) return;
        writeCookie(cookie, value);
        document.documentElement.dataset[attr] = value;
    }, [attr, cookie, value]);

    // The preset is an app-wide setting; the cookie only paints the last one before it loads.
    useEffect(() => {
        if (ready && valid.has(saved)) setValue(saved);
    }, [saved, ready, valid]);

    return [value, setValue] as const;
}

type ThemeContextType = {
    activeTheme: string;
    setActiveTheme: (theme: string) => void;
    activeStyle: string;
    setActiveStyle: (style: string) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ActiveThemeProvider({ children }: { children: ReactNode }) {
    const { settings, isLoading } = useSettings();
    const [activeTheme, setActiveTheme] = usePreset('theme', settings.theme, !isLoading, VALID_THEMES, DEFAULT_THEME);
    const [activeStyle, setActiveStyle] = usePreset('style', settings.style, !isLoading, VALID_STYLES, DEFAULT_STYLE);

    const value = useMemo(
        () => ({ activeTheme, setActiveTheme, activeStyle, setActiveStyle }),
        [activeTheme, setActiveTheme, activeStyle, setActiveStyle],
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeConfig() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useThemeConfig must be used within an ActiveThemeProvider');
    }
    return context;
}
