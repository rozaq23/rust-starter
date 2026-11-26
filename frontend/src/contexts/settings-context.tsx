import { createContext, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';

import { $api } from '@/lib/api';
import { configureClock } from '@/lib/clock';

/** Public settings (Pengaturan Sistem): `GET /api/settings/public`, no login needed. */
interface Settings {
    app_name: string;
    timezone: string;
    date_format: string;
}

/** Shown until the server answers (and if it cannot). Mirrors the backend defaults. */
const DEFAULTS: Settings = {
    app_name: 'Starter Admin',
    timezone: 'Asia/Jakarta',
    date_format: 'dd/MM/yyyy',
};

interface SettingsContextType {
    settings: Settings;
    isLoading: boolean;
    error: Error | null;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider = ({ children }: { children: ReactNode }) => {
    const query = $api.useQuery('get', '/api/settings/public', {}, { staleTime: 60_000 });

    const settings = useMemo<Settings>(
        () =>
            query.data
                ? {
                      app_name: query.data.appName,
                      timezone: query.data.timezone,
                      date_format: query.data.dateFormat,
                  }
                : DEFAULTS,
        [query.data],
    );

    useEffect(() => {
        document.title = settings.app_name;
        configureClock({ timeZone: settings.timezone, dateFormat: settings.date_format });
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
