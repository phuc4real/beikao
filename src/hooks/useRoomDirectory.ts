import { useEffect, useRef, useState } from 'react';
import { fetchDirectory, subscribeDirectory, type DirectoryRoom } from '@/network/cf/rooms';

/** Live list of public rooms; re-fetches on any directory change ping. */
export function useRoomDirectory() {
  const [rooms, setRooms] = useState<DirectoryRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const next = await fetchDirectory();
      if (active) {
        setRooms(next);
        setLoading(false);
      }
    };
    void refresh();
    const unsub = subscribeDirectory(() => {
      // Coalesce bursts of row changes into one re-fetch.
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => void refresh(), 300);
    });
    return () => {
      active = false;
      if (debounce.current) clearTimeout(debounce.current);
      unsub();
    };
  }, []);

  return { rooms, loading };
}
