import type {
    ReactNode} from 'react';
import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState
} from 'react';

import { useSettings } from '@/contexts/settings-context';

import { DEFAULT_THEME, THEMES } from './theme.config';

const COOKIE_NAME = 'active_theme';
const VALID_THEMES = new Set(THEMES.map((t) => t.value));

function setThemeCookie(theme: string) {
    if (typeof window === 'undefined') return;
    document.cookie = `${COOKIE_NAME}=${theme}; path=/; max-age=31536000; SameSite=Lax; ${window.location.protocol === 'https:' ? 'Secure;' : ''}`;
}

type ThemeContextType = {
    activeTheme: string;
    setActiveTheme: (theme: string) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ActiveThemeProvider({
    children,
    initialTheme
}: {
    children: ReactNode;
    initialTheme?: string;
}) {
    const [activeTheme, setActiveTheme] = useState<string>(
        () => {
            if (typeof window !== 'undefined') {
                const match = document.cookie.match(new RegExp('(^| )' + COOKIE_NAME + '=([^;]+)'));
                // Ignore an old cookie pointing at a theme that has since been removed.
                if (match && VALID_THEMES.has(match[2])) return match[2];
            }
            return initialTheme && VALID_THEMES.has(initialTheme) ? initialTheme : DEFAULT_THEME;
        }
    );

    useEffect(() => {
        const currentTheme = document.documentElement.dataset.theme;
        if (currentTheme !== activeTheme) {
            setThemeCookie(activeTheme);
            delete document.documentElement.dataset.theme;
            if (activeTheme) {
                document.documentElement.dataset.theme = activeTheme;
            }
        }
    }, [activeTheme]);

    // The preset is an app-wide setting; the cookie only paints the last one before it loads.
    const { settings, isLoading } = useSettings();
    useEffect(() => {
        if (!isLoading && VALID_THEMES.has(settings.theme)) setActiveTheme(settings.theme);
    }, [settings.theme, isLoading]);

    const value = useMemo(() => ({ activeTheme, setActiveTheme }), [activeTheme]);

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeConfig() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useThemeConfig must be used within an ActiveThemeProvider');
    }
    return context;
}
