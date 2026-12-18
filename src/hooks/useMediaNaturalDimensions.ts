import { useCallback, useState } from 'react';

export interface NaturalMediaDimensions {
  width: number;
  height: number;
}

/**
 * Stores detected natural image/video dimensions keyed by media URL so switching
 * gallery slides, cards, or responsive device URLs never leaks dimensions from
 * another asset and immediately drives accurate `'original'` aspect ratios.
 */
export function useMediaNaturalDimensions() {
  const [dimensionsByUrl, setDimensionsByUrl] = useState<
    Record<string, NaturalMediaDimensions>
  >({});

  const recordDimensions = useCallback((url: string | undefined, width: number, height: number) => {
    const cleanUrl = typeof url === 'string' ? url.trim() : '';
    if (!cleanUrl || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return;
    }
    setDimensionsByUrl((prev) => {
      const existing = prev[cleanUrl];
      if (existing && existing.width === width && existing.height === height) {
        return prev;
      }
      return {
        ...prev,
        [cleanUrl]: { width, height },
      };
    });
  }, []);

  const getDimensions = useCallback(
    (url: string | undefined): NaturalMediaDimensions | undefined => {
      const cleanUrl = typeof url === 'string' ? url.trim() : '';
      return cleanUrl ? dimensionsByUrl[cleanUrl] : undefined;
    },
    [dimensionsByUrl]
  );

  return { dimensionsByUrl, recordDimensions, getDimensions };
}
