import { useEffect, useState } from 'react';

export type ViewportCategory = 'mobile' | 'tablet' | 'desktop';

export interface ViewportInfo {
  width: number;
  height: number;
  device: ViewportCategory;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isNarrow: boolean;
}

function classifyWidth(width: number): ViewportCategory {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

function readViewport(): ViewportInfo {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' ? window.innerHeight : 800;
  const device = classifyWidth(width);
  return {
    width,
    height,
    device,
    isMobile: device === 'mobile',
    isTablet: device === 'tablet',
    isDesktop: device === 'desktop',
    isNarrow: device !== 'desktop',
  };
}

export function useViewport(): ViewportInfo {
  const [info, setInfo] = useState<ViewportInfo>(() => readViewport());

  useEffect(() => {
    const update = () => {
      const next = readViewport();
      document.documentElement.dataset.viewport = next.device;
      setInfo((prev) =>
        prev.width === next.width && prev.height === next.height && prev.device === next.device
          ? prev
          : next
      );
    };

    update();
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', update, { passive: true });

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return info;
}
