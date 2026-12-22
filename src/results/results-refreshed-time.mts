/// <reference lib="dom" />

const RELATIVE_TIME_LIMIT_MINUTES = 60;

export function initializeRefreshedTime(time: HTMLTimeElement) {
  let refreshedAt: number | undefined;
  let timer: number | undefined;
  let visible = false;

  function update(): void {
    if (refreshedAt === undefined) return;

    const minutes = Math.max(0, Math.floor((Date.now() - refreshedAt) / 60_000));
    const absolute = minutes >= RELATIVE_TIME_LIMIT_MINUTES;
    const label = absolute ? `at ${time.title}` : formatRelativeAge(minutes);
    const text = `Updated ${label}`;
    if (time.textContent !== text) time.textContent = text;
    if (absolute) window.clearInterval(timer);
  }

  function updateTimer(): void {
    window.clearInterval(timer);
    if (!visible || refreshedAt === undefined) return;

    timer = window.setInterval(update, 1_000);
    update();
  }

  return {
    set(timestamp: number) {
      refreshedAt = timestamp;
      const date = new Date(timestamp);
      time.dateTime = date.toISOString();
      time.title = date.toLocaleString();
      updateTimer();
    },
    clear() {
      refreshedAt = undefined;
      window.clearInterval(timer);
      time.removeAttribute('datetime');
      time.removeAttribute('title');
      time.textContent = '';
    },
    setVisible(value: boolean) {
      visible = value;
      updateTimer();
    },
  };
}

function formatRelativeAge(minutes: number): string {
  if (minutes === 0) return 'right now';

  return `${minutes} ${minutes === 1 ? 'min' : 'mins'} ago`;
}
