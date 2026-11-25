import { createContext, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';

/** Settings context — apps/api exposes no public settings endpoint yet, so this is local. */
interface Settings {
    app_name?: string;
    app_description?: string;
    app_logo?: string | null;
    app_favicon?: string | null;
    app_letterhead?: string | null;
    [key: string]: string | null | undefined;
}

const STATIC_SETTINGS: Settings = {
    app_name: "Starter Admin",
    app_description: "Core System Base",
};

interface SettingsContextType {
    settings: Settings;
    isLoading: boolean;
    error: Error | null;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider = ({ children }: { children: ReactNode }) => {
    const settings = STATIC_SETTINGS;

    useEffect(() => {
        if (settings.app_name) document.title = settings.app_name;
    }, [settings.app_name]);

    const value = useMemo(
        () => ({ settings, isLoading: false, error: null }),
        [settings],
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error("useSettings must be used within a SettingsProvider");
    }
    return context;
};
