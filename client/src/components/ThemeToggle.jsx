import { useEffect, useState } from 'react';

// The initial theme is set by the inline script in index.html, to avoid a flash.
export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light');

  const apply = (t) => { document.documentElement.dataset.theme = t; setTheme(t); };

  // Follow the system setting until the user picks a theme.
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const h = () => { if (!localStorage.getItem('theme')) apply(mq.matches ? 'dark' : 'light'); };
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className={`btn ghost ${className}`} title={`Switch to ${next} mode`}
      onClick={() => { localStorage.setItem('theme', next); apply(next); }}>
      {next === 'dark' ? '☾ Dark' : '☀ Light'}
    </button>
  );
}
