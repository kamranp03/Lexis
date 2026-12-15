import { useEffect, useRef, useState } from 'react';
import { DESKTOP, getAISettings, type AISettings } from '../../api/client';
import { useAppStore } from '../../stores/appStore';
import { AI_CHOSEN_KEY } from '../../views/AISettingsView';
import { AIChoiceDialog } from './AIChoiceDialog';
import { Tour } from './Tour';
import { PRIVACY_SEEN_KEY, TOUR_SEEN_KEY } from './onboardingKeys';

/**
 * First run, one thing at a time: privacy facts -> choose an AI (until one is chosen) -> tour.
 * Each step is remembered per browser / app install.
 */
export function Onboarding() {
  const { privacyOpen, setPrivacyOpen, tourOpen, setTourOpen, setView } = useAppStore();
  const [aiSettings, setAISettings] = useState<AISettings | null>(null);
  const wasPrivacyOpen = useRef(false);

  const startTour = () => {
    if (localStorage.getItem(TOUR_SEEN_KEY)) return;
    setView('databases');
    setTourOpen(true);
  };

  const checkAI = async () => {
    if (localStorage.getItem(AI_CHOSEN_KEY)) return startTour();
    try {
      const s = await getAISettings();
      // Already configured (local model, own key, or a signed-in desktop Cloud account): nothing to ask.
      if (s.mode !== 'cloud' || (DESKTOP && s.cloud_account)) {
        localStorage.setItem(AI_CHOSEN_KEY, '1');
        return startTour();
      }
      setAISettings(s);
    } catch { startTour(); }
  };

  // Kick off once per app load (the timer's cleanup makes this safe under StrictMode's double mount).
  useEffect(() => {
    const t = setTimeout(() => {
      if (!localStorage.getItem(PRIVACY_SEEN_KEY)) setPrivacyOpen(true);
      else checkAI();
    }, 500);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Privacy dialog closed during first run -> next step.
  useEffect(() => {
    if (wasPrivacyOpen.current && !privacyOpen && localStorage.getItem(PRIVACY_SEEN_KEY) && !localStorage.getItem(TOUR_SEEN_KEY)) checkAI(); // eslint-disable-line react-hooks/set-state-in-effect -- next first-run step after the dialog closes
    wasPrivacyOpen.current = privacyOpen;
  }, [privacyOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {aiSettings && <AIChoiceDialog settings={aiSettings} onDone={(setupOpened) => { setAISettings(null); if (!setupOpened) startTour(); /* else: the tour runs next time */ }} />}
      {tourOpen && <Tour onClose={() => setTourOpen(false)} />}
    </>
  );
}
