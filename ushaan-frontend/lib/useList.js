'use client';

import { useEffect, useState } from 'react';
import api from './api';

export function useList(url) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get(url, { signal }).then(({ data }) => {
      const rows = Array.isArray(data) ? data : data?.data;
      if (!signal.aborted) setResult(Array.isArray(rows) ? { rows } : { error: true });
    }).catch(() => {
      if (!signal.aborted) setResult({ error: true });
    });
    return () => controller.abort();
  }, [url, attempt]);

  function retry() {
    setResult(null);
    setAttempt(value => value + 1);
  }

  return { loading: result === null, rows: result?.rows ?? [], error: result?.error, retry };
}
