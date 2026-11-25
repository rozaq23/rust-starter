import { Suspense, useEffect, useMemo } from "react";

import { useAuth } from "@/hooks/use-auth";
import { parseTemplateParam, pickTemplate, readLastTemplate, writeLastTemplate } from "@/lib/random-template";
import { greetingNow, wibDateNow } from "@/lib/wib-clock";

import { welcomeFirstName } from "./welcome-name";
import { pickQuote } from "./welcome-quotes";
import { WELCOME_TEMPLATES } from "./welcome-templates";

import "./welcome.css";

const STORAGE_KEY = "nn.dashboard-template";

/** The home screen after login: one of ten welcome layouts, random per visit unless `?template=N`. */
export function WelcomePage({ templateParam }: { templateParam?: number }) {
  const { user } = useAuth();
  const count = WELCOME_TEMPLATES.length;

  const index = useMemo(
    () => parseTemplateParam(templateParam, count) ?? pickTemplate(readLastTemplate(STORAGE_KEY, count), count),
    [templateParam, count],
  );
  // One quote, greeting and date per visit: the moments are not built to replay.
  const visit = useMemo(() => ({ quote: pickQuote(), greeting: greetingNow(), date: wibDateNow() }), []);

  useEffect(() => {
    writeLastTemplate(STORAGE_KEY, index);
  }, [index]);

  // Guards a stale stored index from an older, shorter template list.
  const Template = WELCOME_TEMPLATES[index] ?? WELCOME_TEMPLATES[0];

  return (
    <div className="welcome-root relative h-[calc(100svh-4rem)] min-h-[calc(100svh-4rem)] w-full overflow-hidden select-none">
      <Suspense fallback={null}>
        <Template
          greeting={visit.greeting}
          firstName={welcomeFirstName(user?.name, user?.email)}
          date={visit.date}
          quote={visit.quote}
        />
      </Suspense>
    </div>
  );
}
