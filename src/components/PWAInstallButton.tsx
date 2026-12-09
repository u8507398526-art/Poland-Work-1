import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types';

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
  alwaysShowGuideFallback?: boolean;
}

export function PWAInstallButton({
  lang,
  compact = false,
  alwaysShowGuideFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label =
    lang === 'pl'
      ? compact
        ? 'Aplikacja'
        : 'Zainstaluj na telefonie'
      : lang === 'ua'
        ? compact
          ? 'Додаток'
          : 'Встановити на телефон'
        : compact
          ? 'На телефон'
          : 'Установить на телефон';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-purple-400/50 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS || alwaysShowGuideFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 text-xs font-bold text-[#4A2B73] transition-colors hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065] whitespace-nowrap"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#9333EA]" />
          <span>{label}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E1065]/45 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-panel-strong w-full max-w-sm rounded-3xl p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#9333EA] to-[#7E22CE] text-white">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#2E1065]">
                    {lang === 'pl'
                      ? 'Zainstaluj Help Work jak aplikację'
                      : lang === 'ua'
                        ? 'Встановіть Help Work як додаток'
                        : 'Установите Help Work как приложение'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#3B1F60]">
                <div className="rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/90 p-3.5">
                  <div className="font-extrabold text-[#2E1065]">iPhone / iPad (Safari):</div>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                    <li>
                      {lang === 'pl'
                        ? 'Kliknij przycisk «Udostępnij» (ikona ze strzałką w górę) na dolnym pasku Safari.'
                        : lang === 'ua'
                          ? 'Натисніть «Поділитися» (іконка зі стрілкою вгору) на нижній панелі Safari.'
                          : 'Нажмите «Поделиться» (иконка со стрелкой вверх) на нижней панели Safari.'}
                    </li>
                    <li>
                      {lang === 'pl'
                        ? 'Wybierz «Do ekranu początkowego» i kliknij «Dodaj».'
                        : lang === 'ua'
                          ? 'Оберіть «На початковий екран» і натисніть «Додати».'
                          : 'Выберите «На экран „Домой“» и нажмите «Добавить».'}
                    </li>
                  </ol>
                </div>

                {!isIOS && (
                  <div className="rounded-2xl border border-purple-200 bg-[#F3E8FF]/70 p-3.5">
                    <div className="font-extrabold text-[#2E1065]">Android (Chrome):</div>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                      <li>
                        {lang === 'pl'
                          ? 'Otwórz menu przeglądarki (⋮ w prawym górnym rogu).'
                          : lang === 'ua'
                            ? 'Відкрийте меню браузера (⋮ у правому верхньому куті).'
                            : 'Откройте меню браузера (⋮ в правом верхнем углу).'}
                      </li>
                      <li>
                        {lang === 'pl'
                          ? 'Kliknij «Zainstaluj aplikację» lub «Dodaj do ekranu głównego».'
                          : lang === 'ua'
                            ? 'Натисніть «Встановити додаток» або «Додати на головний екран».'
                            : 'Нажмите «Установить приложение» или «Добавить на главный экран».'}
                      </li>
                    </ol>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] py-2.5 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
              >
                {lang === 'pl' ? 'Rozumiem' : lang === 'ua' ? 'Зрозуміло' : 'Понятно'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-100 px-3.5 py-2 text-xs font-extrabold text-amber-950 shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
      <span>
        {lang === 'pl'
          ? 'Brak internetu — wyświetlane są zapisane dane'
          : lang === 'ua'
            ? 'Немає інтернету — показано збережені дані'
            : 'Нет интернета — показаны сохранённые данные'}
      </span>
    </div>
  );
}
