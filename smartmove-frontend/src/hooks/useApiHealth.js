import { useEffect, useState } from 'react';
import { getApiHealth } from '../services/healthService';

export default function useApiHealth() {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    let active = true;

    getApiHealth()
      .then(() => {
        if (active) setStatus('online');
      })
      .catch(() => {
        if (active) setStatus('offline');
      });

    return () => {
      active = false;
    };
  }, []);

  return status;
}
