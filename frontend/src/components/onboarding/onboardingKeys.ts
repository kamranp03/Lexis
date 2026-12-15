import { useAppStore } from '../../stores/appStore';

export const TOUR_SEEN_KEY = 'lexis-tour-seen';
export const PRIVACY_SEEN_KEY = 'lexis-privacy-seen';

/** Opens the tour from the Databases page (also Settings > General "Replay tour"). */
export function useStartTour() {
  const { setView, setAssistantOpen, setTourOpen } = useAppStore();
  return () => { setAssistantOpen(false); setView('databases'); setTourOpen(true); };
}
