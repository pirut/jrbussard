import { useEffect } from 'react';

export function useTitle(title) {
  useEffect(() => {
    const org = 'Commission for the Survey of the Earth';
    document.title = title ? `${title} | ${org}` : `Discrepancy Research Program | ${org}`;
  }, [title]);
}
