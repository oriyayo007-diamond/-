import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { Info } from 'lucide-react';
import { findTopic, HelpAudience, HelpTopicId } from '../data/helpTopics';

interface HelpContextValue {
  isOpen: boolean;
  isAdmin: boolean;
  activeTopicId: HelpTopicId | null;
  activeAudience: HelpAudience;
  openHelp: (topicId?: HelpTopicId, audience?: HelpAudience) => void;
  closeHelp: () => void;
  setActiveTopicId: (topicId: HelpTopicId | null) => void;
  setActiveAudience: (audience: HelpAudience) => void;
}

const HelpContext = createContext<HelpContextValue | null>(null);

export function HelpProvider({
  isAdmin,
  children,
}: {
  isAdmin: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTopicId, setActiveTopicId] = useState<HelpTopicId | null>(null);
  const [activeAudience, setActiveAudienceState] = useState<HelpAudience>('user');

  const setActiveAudience = useCallback(
    (audience: HelpAudience) => {
      if (audience === 'admin' && !isAdmin) {
        setActiveAudienceState('user');
        return;
      }
      setActiveAudienceState(audience);
    },
    [isAdmin]
  );

  const openHelp = useCallback(
    (topicId?: HelpTopicId, audience?: HelpAudience) => {
      if (topicId) {
        const topic = findTopic(topicId, isAdmin);
        if (topic) {
          setActiveAudienceState(topic.audience);
          setActiveTopicId(topic.id);
          setIsOpen(true);
          return;
        }
      }
      setActiveTopicId(null);
      setActiveAudienceState(audience === 'admin' && isAdmin ? 'admin' : 'user');
      setIsOpen(true);
    },
    [isAdmin]
  );

  const closeHelp = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <HelpContext.Provider
      value={{
        isOpen,
        isAdmin,
        activeTopicId,
        activeAudience,
        openHelp,
        closeHelp,
        setActiveTopicId,
        setActiveAudience,
      }}
    >
      {children}
    </HelpContext.Provider>
  );
}

export function useHelp(): HelpContextValue {
  const ctx = useContext(HelpContext);
  if (!ctx) {
    throw new Error('useHelp must be used inside HelpProvider');
  }
  return ctx;
}

export function InfoTrigger({
  topicId,
  label = 'הסבר והדרכה',
  className = '',
}: {
  topicId: HelpTopicId;
  label?: string;
  className?: string;
}) {
  const { openHelp, isAdmin } = useHelp();
  // Never render an admin info trigger for non-admin users
  if (!findTopic(topicId, isAdmin)) return null;

  return (
    <button
      type="button"
      onClick={() => openHelp(topicId)}
      aria-label={label}
      title={label}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white ${className}`}
    >
      <Info className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
