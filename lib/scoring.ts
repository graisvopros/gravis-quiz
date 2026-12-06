export function levelFor(percent: number): string {
  if (percent >= 90) return "Отличный результат";
  if (percent >= 75) return "Высокий уровень";
  if (percent >= 50) return "Хороший потенциал, есть над чем работать";
  return "Необходимо улучшить профессиональные знания";
}

export function formatDuration(sec: number | null | undefined): string {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m} мин ${String(s).padStart(2, "0")} с`;
}
